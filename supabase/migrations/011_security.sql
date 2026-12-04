-- 011_security.sql: security review fixes (proposed, idempotent, non-destructive).
-- No tables/columns/rows are dropped. Policies are dropped and recreated; grants are tightened.
--
-- !! DEPLOY ORDER: section 4 (event_staff.pay_override column grants) makes any SELECT that names
-- !! pay_override fail. Ship the one-line app change first: lib/data.js:36, remove `pay_override`
-- !! from the event_staff(...) embed (the column is NULL on every row today and no UI writes it;
-- !! staffCost() already treats a missing value as "no override").

begin;

-- 1) anon never reads tables directly (the only anon path is rpc/calendar_feed).
--    Also drop privileges nobody needs through PostgREST (TRUNCATE bypasses RLS).
revoke all on all tables in schema public from anon;
revoke truncate, trigger, references on all tables in schema public from authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke truncate, trigger, references on tables from authenticated;

-- 2) Functions: nothing SECURITY DEFINER is callable by anon except the token-gated calendar feed.
revoke execute on function public.my_role()           from public, anon;
revoke execute on function public.is_admin()          from public, anon;
revoke execute on function public.is_member()         from public, anon;
revoke execute on function public.can_edit_events()   from public, anon;
revoke execute on function public.is_on_event(uuid)   from public, anon;
revoke execute on function public.event_vendor_info(uuid) from public, anon;
revoke execute on function public.staff_clashes(date, time, time, time, uuid)    from public, anon;
revoke execute on function public.equipment_booked(date, time, time, time, uuid) from public, anon;
revoke execute on function public.event_range(public.events) from public, anon;
revoke execute on function public.staff_answer_guard() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable()    from public, anon, authenticated;
grant execute on function public.my_role(), public.is_admin(), public.is_member(), public.can_edit_events(),
  public.is_on_event(uuid), public.event_vendor_info(uuid),
  public.staff_clashes(date, time, time, time, uuid), public.equipment_booked(date, time, time, time, uuid),
  public.event_range(public.events) to authenticated;
-- calendar_feed stays anon (iCal subscription by secret token); my_calendar_token/rotate/set_loaded stay authenticated-only.
revoke execute on function public.calendar_feed(uuid) from public;

-- 010 may land before or after this file: make sure the purge job is never an RPC.
do $$ begin
  if to_regprocedure('public.purge_cancelled_events()') is not null then
    revoke execute on function public.purge_cancelled_events() from public, anon, authenticated;
  end if;
end $$;

-- Future functions in public: not executable by PUBLIC/anon unless granted explicitly.
alter default privileges for role postgres in schema public revoke execute on functions from anon;

-- Advisor 0011 (mutable search_path).
alter function public.event_range(public.events) set search_path = '';
alter function public.staff_answer_guard() set search_path = '';

-- 3) Deactivated members lose crew access too (is_on_event ignored members.active).
create or replace function public.is_on_event(eid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_member() and exists (
    select 1 from public.event_staff where event_id = eid and user_id = auth.uid()
  )
$$;

-- set_loaded: active crew who have not declined (or editors); same signature and grants.
create or replace function public.set_loaded(eid uuid, eqid uuid, is_loaded boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.can_edit_events() or exists (
    select 1 from public.event_staff s
    where s.event_id = eid and s.user_id = auth.uid() and s.status <> 'declined' and public.is_member()
  )) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.event_equipment
     set loaded_at = case when is_loaded then now() end,
         loaded_by = case when is_loaded then auth.uid() end
   where event_id = eid and (eqid is null or equipment_id = eqid);
end $$;
revoke all on function public.set_loaded(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_loaded(uuid, uuid, boolean) to authenticated;

-- Only link pre-existing auth users whose email is verified.
create or replace function public.link_existing_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  select u.id, new.email, new.name from auth.users u
  where lower(u.email) = new.email and u.email_confirmed_at is not null
  on conflict (id) do nothing;
  return new;
end $$;
revoke execute on function public.link_existing_user() from public, anon, authenticated;

-- 4) Pay is admin-only: nobody reads or writes event_staff.pay_override through the API
--    (workers on an event and editors could read it via staff_read; editors could write it).
--    If per-event pay overrides are ever needed, put them in an admin-only table like rates.
revoke select, insert, update on public.event_staff from authenticated;
grant select (event_id, user_id, status, hours) on public.event_staff to authenticated;
grant insert (event_id, user_id, status, hours) on public.event_staff to authenticated;
grant update (status, hours) on public.event_staff to authenticated;

-- loaded_at/loaded_by are written only by set_loaded (SECURITY DEFINER), never directly.
revoke insert, update on public.event_equipment from authenticated;
grant insert (event_id, equipment_id, quantity) on public.event_equipment to authenticated;
grant update (event_id, equipment_id, quantity) on public.event_equipment to authenticated; -- upsert sets all sent columns

-- 5) Policies: editors may create/edit events but only admin deletes them
--    (a DELETE cascades to event_finance, which editors must not touch).
drop policy if exists events_read   on public.events;
drop policy if exists events_write  on public.events;
drop policy if exists events_insert on public.events;
drop policy if exists events_update on public.events;
drop policy if exists events_delete on public.events;
create policy events_read on public.events for select to authenticated
  using ((select public.can_edit_events()) or public.is_on_event(id));
create policy events_insert on public.events for insert to authenticated
  with check ((select public.can_edit_events()));
create policy events_update on public.events for update to authenticated
  using ((select public.can_edit_events())) with check ((select public.can_edit_events()));
create policy events_delete on public.events for delete to authenticated
  using ((select public.is_admin()));

drop policy if exists staff_answer on public.event_staff;
create policy staff_answer on public.event_staff for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (user_id = (select auth.uid()));

drop policy if exists profiles_self on public.profiles;
create policy profiles_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Gear photos must come from THIS project's bucket (was any *.supabase.co project).
drop policy if exists equipment_member_insert on public.equipment;
create policy equipment_member_insert on public.equipment for insert to authenticated
  with check (
    (select public.is_member()) and added_by = (select auth.uid())
    and char_length(name) between 1 and 80 and quantity between 1 and 999
    and category in ('מיקסרים ושולחנות','רמקולים ומערכות','סאבים','מוניטורים','מיקרופונים','מקורות ונגנים','תאורה','מסכי לד ווידאו','במות, טראסים ותלייה','חשמל וכבילה','קשר והפקה')
    and (photo_url is null or photo_url ~ ('^https://fdbatnbkuaozwlegkhfs\.supabase\.co/storage/v1/object/public/equipment/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(webp|jpg)$'))
  );

-- 6) Storage: uploads only as <uid>/<uuid>.(webp|jpg); still no SELECT policy (no listing), no UPDATE (no overwrite).
drop policy if exists equipment_photo_insert on storage.objects;
create policy equipment_photo_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'equipment' and (select public.is_member())
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg)$'
  );

commit;
