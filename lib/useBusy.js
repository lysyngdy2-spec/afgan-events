'use client';
import { useCallback, useState } from 'react';

// Runs a save and says while it is running. Use this and not useTransition for anything that waits
// for the server: React holds back every screen change until an async transition ends, so one slow
// save made the whole app, tab bar included, look frozen.
// run(work, onError): onError gets a readable message. If work returns LEAVING, the next screen is on
// its way and busy stays on (so a second tap can't save twice) until it arrives or LEAVING_MS pass.
export const LEAVING = Symbol('leaving');
const LEAVING_MS = 10000;

export function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (work, onError) => {
    setBusy(true);
    try {
      if (await work() === LEAVING) await new Promise((r) => setTimeout(r, LEAVING_MS));
    } catch (x) {
      // The server asked to go elsewhere (signed out, or no longer on the team).
      if (typeof x?.digest === 'string' && x.digest.startsWith('NEXT_REDIRECT')) {
        window.location.assign(x.digest.split(';').slice(2, -2).join(';') || '/');
        return;
      }
      onError?.(x?.message || 'משהו השתבש. נסה שוב.', x);
    } finally {
      setBusy(false);
    }
  }, []);
  return [busy, run];
}
