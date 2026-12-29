import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { supabaseServer } from '@/lib/supabase-server';
import { AUTHORIZATION_ID } from '@/lib/mcp/consent';

// Google Identity Services posts the signed ID token here (redirect mode).
// Supabase verifies the token's signature, audience (our client ID) and nonce.
export async function POST(request) {
  const origin = new URL(request.url).origin;
  const fail = () => NextResponse.redirect(`${origin}/login?e=1`, 303);

  let form;
  try { form = await request.formData(); } catch { return fail(); }
  const credential = form.get('credential');
  const store = await cookies();
  const nonce = store.get('g_nonce')?.value;
  const csrfCookie = store.get('g_csrf_token')?.value;
  const csrfBody = form.get('g_csrf_token');
  if (typeof credential !== 'string' || !nonce) return fail();
  if (csrfCookie && csrfCookie !== csrfBody) return fail();

  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: credential, nonce });
  store.set('g_nonce', '', { path: '/auth', maxAge: 0, secure: true, sameSite: 'none' });
  if (error) return fail();
  // Signed in on the way to connecting Claude (see middleware.js): back to that screen.
  const asked = store.get('claude_connect')?.value;
  if (asked) store.set('claude_connect', '', { path: '/auth', maxAge: 0, secure: true, sameSite: 'none' });
  return NextResponse.redirect(AUTHORIZATION_ID.test(asked || '') ? `${origin}/oauth/consent?authorization_id=${asked}` : `${origin}/`, 303);
}
