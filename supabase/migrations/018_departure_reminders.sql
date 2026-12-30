-- 018_departure_reminders.sql: a push two and a half hours before an event, to everyone on its crew.
-- Additive only: one table, two functions, one cron job. Nothing existing changes.
--
-- Counted from the setup time when there is one, otherwise from the start time.
-- Same way in as the hours report (016): the database calls the app with a one-time token,
-- the app trades it for the phones to send to. No key to keep anywhere.

-- One row per person per event per time, so nobody is reminded twice, and an event that moved
-- to another time reminds again at the new one.
create table if not exists public.departure_reminders (
  event_id   uuid not null references public.events on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  leaves_for timestamptz not null,
  token      uuid not null,
  claimed_at timestamptz,
  primary key (event_id, user_id, leaves_for)
);
create index if not exists departure_reminders_user on public.departure_reminders (user_id);
create index if not exists departure_reminders_token on public.departure_reminders (token);
alter table public.departure_reminders enable row level security;
revoke all on public.departure_reminders from public, anon, authenticated;

create extension if not exists pg_net;

create or replace function public.queue_departure_reminders() returns void
language plpgsql security definer set search_path = public as $$
declare
  lead constant interval := '2 hours 30 minutes';
  t uuid := gen_random_uuid();
begin
  -- Only people with a phone connected. Added to the event late: reminded on the next run, but not
  -- in the last half hour, when "get ready to leave" is no longer useful.
  insert into public.departure_reminders (event_id, user_id, leaves_for, token)
    select e.id, s.user_id, lower(public.event_range(e)), t
    from public.events e
    join public.event_staff s on s.event_id = e.id and s.status <> 'declined'
    join public.profiles p on p.id = s.user_id
    join public.members m on m.email = p.email and m.active
    where e.status = 'confirmed'
      and e.event_date between current_date - 1 and current_date + 2
      and lower(public.event_range(e)) > now() + interval '30 minutes'
      and lower(public.event_range(e)) <= now() + lead
      and exists (select 1 from public.push_subscriptions b where b.user_id = s.user_id)
  -- Not claimed: the last call never reached the app, so try again with a new token.
  on conflict (event_id, user_id, leaves_for) do update set token = excluded.token
    where departure_reminders.claimed_at is null;
  if not found then return; end if;
  perform net.http_post(
    url := 'https://afgan-sl.vercel.app/api/departure-reminder',
    body := jsonb_build_object('token', t),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 20000);
end $$;
revoke execute on function public.queue_departure_reminders() from public, anon, authenticated;

-- Marks the token used and returns one row per phone. Checks again that the event is still on, at
-- the same time, and that the person is still on it.
create or replace function public.claim_departure_reminders(p_token uuid)
returns table (event_id uuid, title text, location text, setup_time time, start_time time, leaves_for timestamptz,
               name text, endpoint text, p256dh text, auth text)
language sql volatile security definer set search_path = public as $$
  with mine as (
    update public.departure_reminders r set claimed_at = now()
    where r.token = p_token and r.claimed_at is null and r.leaves_for > now()
    returning r.event_id, r.user_id, r.leaves_for
  )
  select e.id, e.title, e.location, e.setup_time, e.start_time, c.leaves_for, p.name, b.endpoint, b.p256dh, b.auth
  from mine c
  join public.events e on e.id = c.event_id and e.status = 'confirmed' and lower(public.event_range(e)) = c.leaves_for
  join public.event_staff s on s.event_id = c.event_id and s.user_id = c.user_id and s.status <> 'declined'
  join public.profiles p on p.id = c.user_id
  join public.push_subscriptions b on b.user_id = c.user_id
$$;
revoke execute on function public.claim_departure_reminders(uuid) from public;
grant execute on function public.claim_departure_reminders(uuid) to anon, authenticated;

select cron.schedule('departure-reminders', '*/5 * * * *', 'select public.queue_departure_reminders()');
