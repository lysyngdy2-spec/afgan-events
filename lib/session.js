import 'server-only';
import { cache } from 'react';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase-server';

// The signed-in member, or a redirect. Role comes from the DB, never from the client.
// cache(): layout and page share one lookup per request.
// One Supabase client per request, shared by everything that renders it.
export const getClient = cache(() => supabaseServer());

// The member row, kept for a few seconds in this server instance. One phone opening the app
// sends a burst of requests (the page, tab prefetches, server actions), and each used to look
// the role up again: in prod that was ~580 profile reads a day against ~270 event reads.
// Only good answers are kept (an error or "not a member" is asked again next time).
// A role change or a disabled member reaches the screens within MEMBER_TTL; the database
// itself (RLS) checks the role on every query, so nothing is shown that it would not allow.
const MEMBER_TTL = 10_000;
const members = new Map(); // user id -> { at, row: Promise }

function memberRow(supabase, id) {
  const hit = members.get(id);
  if (hit && Date.now() - hit.at < MEMBER_TTL) return hit.row;
  const row = supabase.from('profiles')
    .select('id, email, name, members(role, can_edit_events, active), hours_viewers(user_id)').eq('id', id).maybeSingle()
    .then(({ data, error }) => {
      // A failed lookup is not "not a member": the screen offers to try again.
      if (error) throw error;
      if (!data?.members?.active) members.delete(id);
      return data;
    }).catch((x) => { members.delete(id); throw x; });
  members.set(id, { at: Date.now(), row });
  if (members.size > 500) members.delete(members.keys().next().value);
  return row;
}

// Who is calling, without redirecting: { me } or { why: '/login' | '/no-access' }.
const lookup = cache(async () => {
  const supabase = await getClient();
  // getClaims verifies the JWT signature locally (the signing keys are cached per instance),
  // so no extra round trip.
  const { data, error } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  // The sign-in service didn't answer. That isn't signed out, so don't send anyone to the login screen.
  if (!id && isAuthRetryableFetchError(error)) throw error;
  if (!id) return { why: '/login' };
  const profile = await memberRow(supabase, id);
  const member = profile?.members;
  if (!member?.active) return { why: '/no-access' };
  const isAdmin = member.role === 'admin';
  return { me: { supabase, user: { id }, profile: { id: profile.id, email: profile.email, name: profile.name }, isAdmin, canEdit: isAdmin || member.can_edit_events === true, seesHours: isAdmin && !!profile.hours_viewers } };
});

export const getMe = cache(async () => {
  const { me, why } = await lookup();
  if (!me) redirect(why);
  return me;
});

// For API routes: the member, or null (the route answers 401/403 itself instead of a redirect).
export async function findMe() {
  return (await lookup()).me || null;
}

// The crew's hours are for the people in hours_viewers (migration 019), not for every admin.
export async function requireHours() {
  const me = await requireAdmin();
  if (!me.seesHours) redirect('/manage');
  return me;
}

export async function requireAdmin() {
  const me = await getMe();
  if (!me.isAdmin) redirect('/');
  return me;
}
