-- 012_indexes.sql — covering indexes for foreign keys and the app's real filters.
-- Only additive `create index if not exists`; no existing index is duplicated
-- (checked against pg_indexes: every table has just its PK/unique keys today).
-- Must run after 010_cancelled_cleanup (it needs events.cancelled_at).
-- Tables are tiny (<100 rows), so plain CREATE INDEX locks are a non-issue.

-- Foreign keys flagged by the performance advisor (unindexed_foreign_keys).
-- event_equipment(event_id, ...) and event_staff(event_id, ...) are already led by their PKs.
create index if not exists event_equipment_equipment_id_idx on public.event_equipment (equipment_id); -- equipment delete cascade, equipment_booked()
create index if not exists event_equipment_loaded_by_idx    on public.event_equipment (loaded_by); -- 008, ON DELETE SET NULL from profiles
create index if not exists event_staff_user_id_idx          on public.event_staff (user_id);      -- profile delete cascade, staff_answer policy, calendar_feed
create index if not exists event_vendors_event_id_idx       on public.event_vendors (event_id);   -- saveEvent delete, eventFormData, event cascade/purge
create index if not exists event_vendors_vendor_id_idx      on public.event_vendors (vendor_id);
create index if not exists expenses_event_id_idx            on public.expenses (event_id); -- ON DELETE SET NULL during purge
create index if not exists events_created_by_idx            on public.events (created_by);
create index if not exists equipment_added_by_idx           on public.equipment (added_by);
create index if not exists push_subscriptions_user_id_idx   on public.push_subscriptions (user_id);
create index if not exists spec_presets_created_by_idx      on public.spec_presets (created_by);

-- Query-shape indexes.
-- upcomingEvents (lib/data.js:8-11), events list (app/(app)/events/page.js:11), moneySummary range, calendar_feed.
create index if not exists events_event_date_idx on public.events (event_date, start_time);
-- moneySummary expenses range (lib/data.js:39).
create index if not exists expenses_spent_on_idx on public.expenses (spent_on);
-- calendar_feed(p_token): `where p.calendar_token = p_token`, hit by every subscribed calendar app hourly.
create index if not exists profiles_calendar_token_idx on public.profiles (calendar_token); -- column is NOT NULL (001); consider UNIQUE separately

-- Hourly purge from 010: delete from events where status = 'cancelled' and cancelled_at < now() - interval '2 days'.
create index if not exists events_cancelled_purge_idx on public.events (cancelled_at) where status = 'cancelled';
