// Runs in the browser before the app starts (Next loads this file by itself).
import { startMoving } from '@/lib/moving';

// 1. Every screen change shows at once that the tap was heard, even while the server is thinking.
export function onRouterTransitionStart(url) {
  startMoving(url);
}

// 2. No request may hang forever. A phone that wakes up (or moves between Wi-Fi and cellular) can
//    keep sending on a dead connection: the request never fails and never answers, and Next waits
//    for it with no limit, so taps look ignored until the app is closed.
//    - Loading a screen (RSC): give up after FIRST_MS and ask again on a new connection. If that
//      fails too, Next falls back to a normal page load by itself.
//    - Saving (server action): never sent twice; after ACTION_MS it fails with a readable message.
const FIRST_MS = 4000;
const SECOND_MS = 6000;
const ACTION_MS = 20000;

const nativeFetch = window.fetch.bind(window);

// fetch that is aborted if the answer hasn't started within ms (the body may take longer).
function limited(input, init, ms) {
  const ctl = new AbortController();
  const outer = init.signal;
  if (outer?.aborted) ctl.abort();
  else outer?.addEventListener('abort', () => ctl.abort(), { once: true });
  const t = setTimeout(() => ctl.abort(), ms);
  return nativeFetch(input, { ...init, signal: ctl.signal }).finally(() => clearTimeout(t));
}

async function action(input, init) {
  let res;
  try {
    res = await limited(input, init, ACTION_MS);
  } catch {
    throw new Error('אין תשובה מהשרת. בדוק חיבור ונסה שוב.');
  }
  // The app was updated while this screen was open: the server no longer knows this button.
  if (res.headers.get('x-nextjs-action-not-found') === '1') {
    throw Object.assign(new Error('יצאה גרסה חדשה של האפליקציה. סגור ופתח אותה מחדש ונסה שוב.'), { oldVersion: true });
  }
  return res;
}

window.fetch = (input, init) => {
  const h = init?.headers;
  if (h?.['next-action']) return action(input, init);
  if (h?.rsc) {
    return limited(input, init, FIRST_MS).catch((x) => {
      if (init.signal?.aborted) throw x;
      return limited(input, init, SECOND_MS);
    });
  }
  return nativeFetch(input, init);
};
