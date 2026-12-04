-- 014_rls_perf.sql: RLS performance, same access rules. DRAFT, NOT APPLIED. Needs a human to apply.
--
-- Run AFTER 011_security.sql (it checks this and stops otherwise). 011 already rewrote the
-- events, staff_answer, profiles_self, push_own, equipment_member_insert and storage insert
-- policies with (select ...) wrappers; this file does the rest.
--
-- Two changes, both semantics-preserving:
--  A) Row-independent helpers are wrapped as (select public.fn()), so Postgres runs them once per
--     statement (an InitPlan) instead of once per row. is_admin(), is_member() and
--     can_edit_events() each run a members+profiles join, so on a 500-event list that is
--     ~500 joins saved per policy per query. is_on_event(<col>) depends on the row and stays as is
--     (and it is only reached when (select can_edit_events()) is false, i.e. for workers).
--  B) Where a table had an ALL policy plus a SELECT/INSERT/UPDATE policy, both were evaluated for
--     that action (advisor: multiple_permissive_policies, 45 warnings). Each pair becomes one
--     policy per action whose USING is the OR of the old USINGs and whose WITH CHECK is the OR of
--     the old WITH CHECKs. That is exactly how Postgres combines permissive policies, so the
--     allowed rows are identical.
--
-- Roles: the old policies were TO public. They are now TO authenticated, like the ones 011
-- recreated. Equivalent in practice: anon has no table privileges after 011 (step 1), and for any
-- request without a user every one of these expressions is false (auth.uid() is null, the helpers
-- return false). service_role bypasses RLS either way.
--
-- Before -> after (USING / WITH CHECK; "x" = (select public.x()), "uid" = (select auth.uid())):
--   event_staff     staff_write ALL can_edit | staff_read SELECT can_edit() or is_on_event(event_id)
--                   | staff_answer UPDATE (011) user_id=uid and is_member / user_id=uid
--                -> staff_read   SELECT  can_edit or is_on_event(event_id)
--                   staff_insert INSERT  check can_edit
--                   staff_update UPDATE  can_edit or (user_id=uid and is_member) / can_edit or user_id=uid
--                   staff_delete DELETE  can_edit
--   event_equipment event_equipment_write ALL can_edit | event_equipment_read SELECT can_edit() or is_on_event(event_id)
--                -> event_equipment_read SELECT can_edit or is_on_event(event_id); _insert/_update/_delete can_edit
--   equipment       equipment_admin ALL is_admin | equipment_read SELECT is_member | equipment_member_insert INSERT (011)
--                -> equipment_read   SELECT is_admin or is_member
--                   equipment_insert INSERT check is_admin or (<011 member-insert check, unchanged>)
--                   equipment_update UPDATE is_admin / is_admin;  equipment_delete DELETE is_admin
--   members         members_admin ALL is_admin | members_read SELECT is_member
--                -> members_read SELECT is_admin or is_member; members_insert/_update/_delete is_admin
--   profiles        profiles_admin ALL is_admin | profiles_read SELECT is_member | profiles_self UPDATE (011) id=uid
--                -> profiles_read   SELECT is_admin or is_member
--                   profiles_insert INSERT check is_admin
--                   profiles_update UPDATE is_admin or id=uid / is_admin or id=uid
--                   profiles_delete DELETE is_admin
--   event_finance (finance_admin), event_vendors (event_vendors_admin), expenses (expenses_admin),
--   rates (rates_admin), vendors (vendors_admin): ALL is_admin() -> ALL is_admin (ALTER POLICY)
--   spec_presets (spec_presets_edit): ALL can_edit_events() -> ALL can_edit (ALTER POLICY)
--   storage.objects equipment_photo_admin DELETE: bucket='equipment' and is_admin() -> ... and is_admin (ALTER POLICY)
--   events, push_subscriptions, storage equipment_photo_insert: done by 011, untouched here.
--
-- "is_admin or is_member" is left written out (not simplified to is_member) so the equivalence is
-- obvious on review; each costs one InitPlan per statement.

begin;

do $$ begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'events' and policyname = 'events_write') then
    raise exception '014_rls_perf needs 011_security applied first (events_write still exists)';
  end if;
end $$;

-- event_staff ---------------------------------------------------------------------------------
drop policy if exists staff_write  on public.event_staff;
drop policy if exists staff_read   on public.event_staff;
drop policy if exists staff_answer on public.event_staff;
drop policy if exists staff_insert on public.event_staff;
drop policy if exists staff_update on public.event_staff;
drop policy if exists staff_delete on public.event_staff;
create policy staff_read on public.event_staff for select to authenticated
  using ((select public.can_edit_events()) or public.is_on_event(event_id));
create policy staff_insert on public.event_staff for insert to authenticated
  with check ((select public.can_edit_events()));
create policy staff_update on public.event_staff for update to authenticated
  using ((select public.can_edit_events()) or (user_id = (select auth.uid()) and (select public.is_member())))
  with check ((select public.can_edit_events()) or user_id = (select auth.uid()));
create policy staff_delete on public.event_staff for delete to authenticated
  using ((select public.can_edit_events()));

-- event_equipment -----------------------------------------------------------------------------
drop policy if exists event_equipment_write  on public.event_equipment;
drop policy if exists event_equipment_read   on public.event_equipment;
drop policy if exists event_equipment_insert on public.event_equipment;
drop policy if exists event_equipment_update on public.event_equipment;
drop policy if exists event_equipment_delete on public.event_equipment;
create policy event_equipment_read on public.event_equipment for select to authenticated
  using ((select public.can_edit_events()) or public.is_on_event(event_id));
create policy event_equipment_insert on public.event_equipment for insert to authenticated
  with check ((select public.can_edit_events()));
create policy event_equipment_update on public.event_equipment for update to authenticated
  using ((select public.can_edit_events())) with check ((select public.can_edit_events()));
create policy event_equipment_delete on public.event_equipment for delete to authenticated
  using ((select public.can_edit_events()));

-- equipment -----------------------------------------------------------------------------------
drop policy if exists equipment_admin         on public.equipment;
drop policy if exists equipment_read          on public.equipment;
drop policy if exists equipment_member_insert on public.equipment;
drop policy if exists equipment_insert        on public.equipment;
drop policy if exists equipment_update        on public.equipment;
drop policy if exists equipment_delete        on public.equipment;
create policy equipment_read on public.equipment for select to authenticated
  using ((select public.is_admin()) or (select public.is_member()));
-- Second branch: 011's equipment_member_insert check, character for character.
create policy equipment_insert on public.equipment for insert to authenticated
  with check (
    (select public.is_admin())
    or (
      (select public.is_member()) and added_by = (select auth.uid())
      and char_length(name) between 1 and 80 and quantity between 1 and 999
      and category in ('מיקסרים ושולחנות','רמקולים ומערכות','סאבים','מוניטורים','מיקרופונים','מקורות ונגנים','תאורה','מסכי לד ווידאו','במות, טראסים ותלייה','חשמל וכבילה','קשר והפקה')
      and (photo_url is null or photo_url ~ ('^https://fdbatnbkuaozwlegkhfs\.supabase\.co/storage/v1/object/public/equipment/' || (select auth.uid())::text || '/[0-9a-f-]{36}\.(webp|jpg)$'))
    )
  );
create policy equipment_update on public.equipment for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy equipment_delete on public.equipment for delete to authenticated
  using ((select public.is_admin()));

-- members -------------------------------------------------------------------------------------
drop policy if exists members_admin  on public.members;
drop policy if exists members_read   on public.members;
drop policy if exists members_insert on public.members;
drop policy if exists members_update on public.members;
drop policy if exists members_delete on public.members;
create policy members_read on public.members for select to authenticated
  using ((select public.is_admin()) or (select public.is_member()));
create policy members_insert on public.members for insert to authenticated
  with check ((select public.is_admin()));
create policy members_update on public.members for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy members_delete on public.members for delete to authenticated
  using ((select public.is_admin()));

-- profiles ------------------------------------------------------------------------------------
drop policy if exists profiles_admin  on public.profiles;
drop policy if exists profiles_read   on public.profiles;
drop policy if exists profiles_self   on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
drop policy if exists profiles_delete on public.profiles;
create policy profiles_read on public.profiles for select to authenticated
  using ((select public.is_admin()) or (select public.is_member()));
create policy profiles_insert on public.profiles for insert to authenticated
  with check ((select public.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using ((select public.is_admin()) or id = (select auth.uid()))
  with check ((select public.is_admin()) or id = (select auth.uid()));
create policy profiles_delete on public.profiles for delete to authenticated
  using ((select public.is_admin()));

-- Single-policy tables: same command (ALL), so ALTER POLICY in place ----------------------------
alter policy finance_admin       on public.event_finance to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy event_vendors_admin on public.event_vendors to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy expenses_admin      on public.expenses      to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy rates_admin         on public.rates         to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy vendors_admin       on public.vendors       to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
alter policy spec_presets_edit   on public.spec_presets  to authenticated using ((select public.can_edit_events())) with check ((select public.can_edit_events()));

-- Storage: gear photo delete (admin). Roles were already authenticated.
alter policy equipment_photo_admin on storage.objects
  using (bucket_id = 'equipment' and (select public.is_admin()));

commit;

-- Check after applying: the performance advisor should show no auth_rls_initplan and no
-- multiple_permissive_policies warnings, and
--   select tablename, cmd, count(*) from pg_policies where schemaname = 'public'
--   group by 1, 2 having count(*) > 1;   -- expect 0 rows
