import 'server-only';
import { createClient, isAuthRetryableFetchError } from '@supabase/supabase-js';

// Claude reaches the app with an access token that Supabase Auth gave it after the person pressed
// "approve" on /oauth/consent. The token belongs to that person, so every query below runs under
// their own Row Level Security: Claude can never do more than they can do in the app.
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const noSession = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };

export const AUTH_SERVER = `${String(URL_).replace(/\/+$/, '')}/auth/v1`;
export const mcpUrl = (origin) => `${origin}/api/mcp`;
export const metadataUrl = (origin) => `${origin}/.well-known/oauth-protected-resource/api/mcp`;

// { me } | { status: 401 } (sign in again) | { status: 403 } (not on the team) | { status: 503 } (try again).
export async function memberFromToken(request) {
  const token = /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(request.headers.get('authorization') || '')?.[1];
  if (!token) return { status: 401 };
  const supabase = createClient(URL_, ANON, { auth: noSession, global: { headers: { Authorization: `Bearer ${token}` } } });
  // Checks signature and expiry.
  const { data, error } = await supabase.auth.getClaims(token).catch((x) => ({ error: x }));
  // The sign-in service is down for a moment. A 401 here would make Claude ask the person to reconnect.
  if (isAuthRetryableFetchError(error)) return { status: 503 };
  const id = data?.claims?.sub;
  if (error || !id || data.claims.role !== 'authenticated') return { status: 401 };
  const { data: profile, error: readError } = await supabase.from('profiles')
    .select('id, name, members(role, can_edit_events, active)').eq('id', id).maybeSingle();
  if (readError) return { status: 503 };
  const member = profile?.members;
  if (!member?.active) return { status: 403 };
  const isAdmin = member.role === 'admin';
  return { me: { supabase, user: { id }, profile: { id, name: profile.name }, isAdmin, canEdit: isAdmin || member.can_edit_events === true } };
}
