-- A spec that belongs to the event itself: free text (pasted) and/or one file (PDF or picture).
-- It never touches the warehouse; warehouse gear stays in event_equipment. An event with no row
-- here and no gear is simply an event without a spec.
-- Its own table (not columns on events), so the app keeps working before this file is applied.

begin;

create table public.event_specs (
  event_id uuid primary key references public.events on delete cascade,
  body text check (char_length(body) <= 20000),
  file_path text check (file_path ~ '^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$'),
  file_name text check (char_length(file_name) <= 200),
  updated_at timestamptz not null default now(),
  check (body is not null or file_path is not null)
);
-- The storage read rule below looks events up by file.
create index event_specs_file_path_idx on public.event_specs (file_path) where file_path is not null;

alter table public.event_specs enable row level security;
revoke all on public.event_specs from anon, authenticated;
grant select, insert, update, delete on public.event_specs to authenticated;

-- Same rule as event_equipment: editors write, the event's crew reads.
create policy event_specs_read on public.event_specs for select to authenticated
  using ((select public.can_edit_events()) or public.is_on_event(event_id));
create policy event_specs_insert on public.event_specs for insert to authenticated
  with check ((select public.can_edit_events()));
create policy event_specs_update on public.event_specs for update to authenticated
  using ((select public.can_edit_events())) with check ((select public.can_edit_events()));
create policy event_specs_delete on public.event_specs for delete to authenticated
  using ((select public.can_edit_events()));

-- Private bucket: a client's file is opened only through a short-lived signed link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-specs', 'event-specs', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

-- Crew can open a file only if it is the spec of an event they can see (event_specs has its own RLS,
-- which applies inside this subquery). A copied event points at the same file, so this goes by path.
create policy event_specs_file_read on storage.objects for select to authenticated
  using (bucket_id = 'event-specs' and (
    (select public.can_edit_events())
    or exists (select 1 from public.event_specs s where s.file_path = objects.name)
  ));
create policy event_specs_file_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'event-specs' and (select public.can_edit_events())
    and name ~ '^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$');
create policy event_specs_file_delete on storage.objects for delete to authenticated
  using (bucket_id = 'event-specs' and (select public.can_edit_events()));

commit;
