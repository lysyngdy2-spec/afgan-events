-- 015_push_targets.sql: web push to crew who were just added to an event and still have to answer.
-- Additive only: two functions, no table or row changes. push_subscriptions (001) and its
-- own-rows policy push_own stay as they are: each phone saves and removes its own subscription.
--
-- Who may send: only someone who can edit events (the same person who just saved the crew).
-- What they get back: subscriptions of people who are on THAT event with status 'pending'
-- and are in the list they pass. Nothing else in the table is readable this way.

create or replace function public.push_targets(p_event uuid, p_users uuid[])
returns table (user_id uuid, name text, endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select s.user_id, p.name, s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  join public.profiles p on p.id = s.user_id
  join public.event_staff es on es.user_id = s.user_id and es.event_id = p_event and es.status = 'pending'
  where public.can_edit_events() and s.user_id = any(p_users)
$$;

-- The push service says a subscription is gone (404/410: app removed, permission revoked).
-- The sender forgets it so it isn't tried again. Limited to subscriptions of that event's crew.
create or replace function public.push_forget(p_event uuid, p_endpoints text[])
returns void
language sql security definer set search_path = public as $$
  delete from public.push_subscriptions s
  where public.can_edit_events()
    and s.endpoint = any(p_endpoints)
    and exists (select 1 from public.event_staff es where es.event_id = p_event and es.user_id = s.user_id)
$$;

revoke execute on function public.push_targets(uuid, uuid[]) from public, anon;
revoke execute on function public.push_forget(uuid, text[]) from public, anon;
grant execute on function public.push_targets(uuid, uuid[]) to authenticated;
grant execute on function public.push_forget(uuid, text[]) to authenticated;
