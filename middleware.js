import { createServerClient } from '@supabase/ssr';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';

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
  if (!user && !open) return NextResponse.redirect(new URL('/login', request.url));
  return response;
}

export const config = {
  matcher: ['/((?!_next|icons|fonts|manifest.webmanifest|sw.js|favicon.ico|api/ics|api/hours-report).*)'],
};
