-- Cancelled events are deleted automatically two days after they were cancelled.
-- cancelled_at is stamped by a trigger (so it is right however the status changes),
-- and a pg_cron job deletes due events every hour. Staff, gear lines, vendors and
-- finance rows go with the event (on delete cascade); expenses stay, unlinked.

alter table public.events add column if not exists cancelled_at timestamptz;

create or replace function public.stamp_cancelled_at() returns trigger
language plpgsql as $$
begin
  if new.status = 'cancelled' and (tg_op = 'INSERT' or old.status is distinct from 'cancelled') then
    new.cancelled_at := now();
  elsif new.status <> 'cancelled' then
    new.cancelled_at := null;
  end if;
  return new;
end $$;

drop trigger if exists events_cancelled_at on public.events;
create trigger events_cancelled_at
  before insert or update of status on public.events
  for each row execute function public.stamp_cancelled_at();

-- Events cancelled before this migration: the cancel was their last update.
update public.events set cancelled_at = updated_at
  where status = 'cancelled' and cancelled_at is null;

create or replace function public.purge_cancelled_events() returns integer
language sql security definer set search_path = public as $$
  with gone as (
    delete from public.events
    where status = 'cancelled' and cancelled_at < now() - interval '2 days'
    returning 1
  )
  select count(*)::int from gone
$$;
revoke all on function public.purge_cancelled_events() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'purge-cancelled-events';
select cron.schedule('purge-cancelled-events', '7 * * * *', 'select public.purge_cancelled_events()');
