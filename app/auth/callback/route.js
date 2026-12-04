import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase-server';

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  // Always back to our own origin; no "next" parameter is followed.
  if (!code) return NextResponse.redirect(`${origin}/login`);
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.exchangeCodeForSession(code).catch(() => ({ error: true }));
  return NextResponse.redirect(error ? `${origin}/login?e=1` : `${origin}/`);
}
