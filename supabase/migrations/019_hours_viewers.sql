-- 019_hours_viewers.sql: only Nir sees the crew's hours. Other admins see their own, like everyone else.
-- Run before the code that reads it is deployed. Hours already logged are not touched.

-- 1) Who may see everyone's hours. Being an admin is not enough, and no one can add themselves from the app:
--    there is no write access here at all, only SQL by the project owner changes the list.
create table if not exists public.hours_viewers (
  user_id uuid primary key references public.profiles on delete cascade
);
alter table public.hours_viewers enable row level security;
revoke all on public.hours_viewers from public, anon, authenticated;
grant select on public.hours_viewers to authenticated;
create policy hours_viewers_read on public.hours_viewers for select to authenticated
  using (user_id = (select auth.uid()));

insert into public.hours_viewers (user_id)
  select p.id from public.profiles p join public.members m on m.email = p.email
  where m.name = 'ניר' and m.role = 'admin' and m.active
  on conflict do nothing;

create or replace function public.can_see_hours() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() and exists (select 1 from public.hours_viewers v where v.user_id = auth.uid())
$$;
revoke execute on function public.can_see_hours() from public, anon;
grant execute on function public.can_see_hours() to authenticated;

-- 2) The rule itself, in the database, so no screen or API can get around it.
alter policy work_hours_read on public.work_hours
  using ((select public.can_see_hours()) or (user_id = (select auth.uid()) and (select public.is_member())));

-- 3) The monthly report goes to the same people. Same function as in 016, only the last join is different.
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
    join public.hours_viewers v on v.user_id = s.user_id
    join public.profiles p on p.id = s.user_id
    join public.members b on b.email = p.email and b.active and b.role = 'admin';
end $$;
