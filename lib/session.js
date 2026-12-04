import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase-server';

// The signed-in member, or a redirect. Role comes from the DB, never from the client.
// cache(): layout and page share one lookup per request.
// One Supabase client per request, shared by everything that renders it.
export const getClient = cache(() => supabaseServer());

// Who is calling, without redirecting: { me } or { why: '/login' | '/no-access' }.
const lookup = cache(async () => {
  const supabase = await getClient();
  // getClaims verifies the JWT signature (locally when possible), so no extra round trip.
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return { why: '/login' };
  const { data: profile } = await supabase.from('profiles')
    .select('id, email, name, members(role, can_edit_events, active)').eq('id', id).maybeSingle();
  const member = profile?.members;
  if (!member?.active) return { why: '/no-access' };
  const isAdmin = member.role === 'admin';
  return { me: { supabase, user: { id }, profile: { id: profile.id, email: profile.email, name: profile.name }, isAdmin, canEdit: isAdmin || member.can_edit_events === true } };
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

export async function requireAdmin() {
  const me = await getMe();
  if (!me.isAdmin) redirect('/');
  return me;
}
