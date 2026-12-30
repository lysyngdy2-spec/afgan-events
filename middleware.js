import { createServerClient } from '@supabase/ssr';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { AUTHORIZATION_ID } from '@/lib/mcp/consent';

export async function middleware(request) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data, error } = await supabase.auth.getClaims();
  // The sign-in service is down for a moment: let the page through; it checks again and offers a retry.
  if (isAuthRetryableFetchError(error)) return response;
  const user = data?.claims?.sub;
  const path = request.nextUrl.pathname;
  const open = ['/login', '/auth', '/privacy'].some((p) => path === p || path.startsWith(`${p}/`));
  // API calls get a plain 401 (a redirect to the login page would come back as HTML to a fetch).
  if (!user && path.startsWith('/api/')) return NextResponse.json({ error: 'צריך להתחבר מחדש' }, { status: 401 });
  if (!user && !open) {
    const login = NextResponse.redirect(new URL('/login', request.url));
    // Connecting Claude starts at /oauth/consent, often in a browser that isn't signed in yet. Only the
    // request's id is kept (never an address), and /auth/google brings the person back to it.
    // SameSite=None: Google reaches /auth/google with a cross-site POST.
    const asked = path === '/oauth/consent' ? request.nextUrl.searchParams.get('authorization_id') : null;
    if (AUTHORIZATION_ID.test(asked || '')) login.cookies.set('claude_connect', asked, { path: '/auth', maxAge: 600, httpOnly: true, secure: true, sameSite: 'none' });
    return login;
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next|icons|fonts|manifest.webmanifest|sw.js|favicon.ico|api/ics|api/hours-report|api/departure-reminder|api/mcp|\\.well-known).*)'],
};
