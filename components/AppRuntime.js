'use client';
import { Suspense, useEffect, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { markFresh } from '@/lib/fresh';
import { stopMoving } from '@/lib/moving';

const AWAY_MS = 60000;
// Only screens where nothing is typed are refreshed on return: a refresh that fails becomes a page
// reload, and that must never cost anyone a half-filled form.
const viewOnly = (path) => path === '/' || path === '/events' || (/^\/events\/[^/]+$/.test(path) && path !== '/events/new');

// Is the server reachable right now? Also gets a phone that just woke up onto a live connection.
async function reachable() {
  for (const ms of [4000, 8000]) {
    try {
      const res = await fetch('/manifest.webmanifest', { cache: 'no-store', signal: AbortSignal.timeout(ms) });
      if (res.ok) return true;
    } catch {}
  }
  return false;
}

// The next screen is up: the "on the way" bar goes away.
function Landed() {
  const path = usePathname();
  const search = useSearchParams();
  useEffect(() => { stopMoving(); }, [path, search]);
  return null;
}

// Registers the service worker, and when it showed a saved copy of the page
// because the server was slow, swaps in the fresh data as soon as it lands.
export default function AppRuntime() {
  const router = useRouter();
  const path = usePathname();
  // Landing on the sign-in or no-access screen means no one is signed in here any more:
  // drop the saved pages too (covers an expired session or the other sign-out button).
  useEffect(() => {
    if (path !== '/login' && path !== '/no-access') return;
    try { caches.delete('pages-v1'); } catch {}
    // The next person to sign in on this phone gets it connected to their own notifications.
    try { localStorage.removeItem('afgan-push-synced'); } catch {}
  }, [path]);
  // iOS Safari only paints :active (the press-down feedback on every button) when the
  // page listens for touches. One passive listener turns it on everywhere.
  useEffect(() => {
    const noop = () => {};
    document.addEventListener('touchstart', noop, { passive: true });
    return () => document.removeEventListener('touchstart', noop);
  }, []);
  useEffect(() => {
    if (!('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
    const onMsg = (e) => { if (e.data?.type === 'fresh') { waiting = false; router.refresh(); markFresh(); } };
    navigator.serviceWorker.addEventListener('message', onMsg);
    // The fresh copy's message can be missed (it landed before this listener); don't stay stale.
    // Refreshed only when the server answers: with no connection a refresh turns into a page reload,
    // which shows the saved copy again, and so on. Until then it keeps checking, more and more slowly.
    let fallback = null, waiting = !!window.__afganStale, wait = 8000;
    const check = async () => {
      clearTimeout(fallback);
      if (!waiting) return;
      const ok = await reachable();
      if (!waiting) return;
      if (ok) { waiting = false; router.refresh(); markFresh(); return; }
      wait = Math.min(wait * 2, 60000);
      clearTimeout(fallback);
      fallback = setTimeout(check, wait);
    };
    if (waiting) fallback = setTimeout(check, wait);
    window.addEventListener('online', check);
    const reg = () => navigator.serviceWorker.register('/sw.js').catch(() => {});
    if (document.readyState === 'complete') reg(); else window.addEventListener('load', reg, { once: true });
    return () => { waiting = false; clearTimeout(fallback); window.removeEventListener('online', check); navigator.serviceWorker.removeEventListener('message', onMsg); };
  }, [router]);
  // Back in the app after a while: bring this screen up to date once. That one request also renews
  // the sign-in and wakes the server and the connection, so the first tap doesn't wait for them.
  const now = useRef(path);
  now.current = path;
  useEffect(() => {
    let left = 0;
    const onVis = async () => {
      if (document.visibilityState === 'hidden') { left = Date.now(); return; }
      if (!left || Date.now() - left < AWAY_MS) return;
      left = 0;
      const from = now.current;
      if (!viewOnly(from)) return;
      if (await reachable() && now.current === from) router.refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [router]);
  return <Suspense><Landed /></Suspense>;
}
