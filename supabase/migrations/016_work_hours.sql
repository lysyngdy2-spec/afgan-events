-- 016_work_hours.sql: hours each worker logs per event, and the end-of-month report to the admin.
-- Additive only: two tables, their policies, three functions, one cron job. Nothing existing changes.

-- 1) One row per person per event. An end time at or before the start is the next morning.
create table if not exists public.work_hours (
  event_id   uuid not null references public.events on delete cascade,
  user_id    uuid not null references public.profiles on delete cascade,
  work_start time not null,
  work_end   time not null,
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id),
  check (work_start <> work_end)
);
create index if not exists work_hours_user on public.work_hours (user_id);
alter table public.work_hours enable row level security;

revoke all on public.work_hours from public, anon, authenticated;
grant select, insert, update, delete on public.work_hours to authenticated;

-- Everyone sees and writes only their own hours. The admin reads all of them, and edits none but his own.
create policy work_hours_read on public.work_hours for select to authenticated
  using ((select public.is_admin()) or (user_id = (select auth.uid()) and (select public.is_member())));
create policy work_hours_insert on public.work_hours for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()) and exists (
    select 1 from public.event_staff s
    where s.event_id = work_hours.event_id and s.user_id = (select auth.uid()) and s.status <> 'declined'));
create policy work_hours_update on public.work_hours for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.event_staff s
    where s.event_id = work_hours.event_id and s.user_id = (select auth.uid()) and s.status <> 'declined'));
create policy work_hours_delete on public.work_hours for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()));

-- 2) The monthly report. On the 30th (last day of February) the database calls the app with a
--    one-time token, the app trades it for the numbers and the admins' phones, and sends the push.
--    No key to keep anywhere: a token works once, within the hour, and only the database makes them.
create table if not exists public.hours_report_runs (
  month      date primary key,
  token      uuid not null default gen_random_uuid(),
  created_at timestamptz not null default now(),
  used_at    timestamptz
);
alter table public.hours_report_runs enable row level security;
revoke all on public.hours_report_runs from public, anon, authenticated;

create extension if not exists pg_net;

create or replace function public.queue_hours_report() returns void
language plpgsql security definer set search_path = public as $$
declare
  d date := (now() at time zone 'Asia/Jerusalem')::date;
  first date := date_trunc('month', d)::date;
  t uuid;
begin
  if d <> least(first + 29, (first + interval '1 month')::date - 1) then return; end if;
  -- The job runs twice that evening; the second run only matters if the first call never arrived.
  insert into public.hours_report_runs (month) values (first)
    on conflict (month) do update set created_at = now() where hours_report_runs.used_at is null
    returning token into t;
  if t is null then return; end if;
  perform net.http_post(
    url := 'https://afgan-sl.vercel.app/api/hours-report',
    body := jsonb_build_object('token', t),
    headers := '{"Content-Type":"application/json"}'::jsonb,
    timeout_milliseconds := 20000);
end $$;
revoke execute on function public.queue_hours_report() from public, anon, authenticated;

-- Marks the token used and returns one row per admin phone, with the month's totals.
create or replace function public.claim_hours_report(p_token uuid)
returns table (month date, workers int, minutes int, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = public as $$
declare m date;
begin
  update public.hours_report_runs r set used_at = now()
    where r.token = p_token and r.used_at is null and r.created_at > now() - interval '1 hour'
    returning r.month into m;
  if m is null then return; end if;
  return query
    with t as (
      select count(distinct w.user_id)::int as workers,
             coalesce(sum(extract(epoch from (w.work_end - w.work_start)) / 60
               + case when w.work_end < w.work_start then 1440 else 0 end), 0)::int as minutes
      from public.work_hours w join public.events e on e.id = w.event_id
      where e.status not in ('cancelled', 'draft')
        and e.event_date >= m and e.event_date < (m + interval '1 month')::date
    )
    select m, t.workers, t.minutes, s.endpoint, s.p256dh, s.auth
    from t, public.push_subscriptions s
    join public.profiles p on p.id = s.user_id
    join public.members b on b.email = p.email and b.active and b.role = 'admin';
end $$;
revoke execute on function public.claim_hours_report(uuid) from public;
grant execute on function public.claim_hours_report(uuid) to anon, authenticated;

-- 17:00 and 17:20 UTC = 19:00 in winter, 20:00 in summer. The function itself picks the right day.
select cron.schedule('hours-report', '0,20 17 28-30 * *', 'select public.queue_hours_report()');
