-- Loading checklist: per event, per gear line, "it's in the vehicle".
-- Anyone on the event's crew (and editors) can tick it; nothing else on the row changes.
alter table public.event_equipment
  add column if not exists loaded_at timestamptz,
  add column if not exists loaded_by uuid references public.profiles on delete set null;

create or replace function public.set_loaded(eid uuid, eqid uuid, is_loaded boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not (public.can_edit_events() or public.is_on_event(eid)) then
    raise exception 'not allowed';
  end if;
  update public.event_equipment
     set loaded_at = case when is_loaded then now() end,
         loaded_by = case when is_loaded then auth.uid() end
   where event_id = eid and (eqid is null or equipment_id = eqid);
end $$;

revoke all on function public.set_loaded(uuid, uuid, boolean) from public, anon;
grant execute on function public.set_loaded(uuid, uuid, boolean) to authenticated;
