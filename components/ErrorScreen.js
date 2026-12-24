'use client';
import { useEffect } from 'react';

// Shown instead of a blank "Application error" page. Two kinds of errors fix themselves with a
// reload: a piece of the app that a newer version replaced, and a button the server no longer knows.
const OLD = /ChunkLoadError|Loading chunk|dynamically imported module|was not found on the server|גרסה חדשה/i;
const KEY = 'afgan-reloaded-at';

export default function ErrorScreen({ error, retry }) {
  useEffect(() => {
    if (!OLD.test(`${error?.name} ${error?.message}`)) return;
    try {
      // Once a minute at most, so a real problem can't turn into a reload loop.
      if (Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 60000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch { return; }
    window.location.reload();
  }, [error]);
  // A plain form's save that ran out of time (instrumentation-client.js) lands here too.
  const save = error?.message?.startsWith('אין תשובה מהשרת');
  return (
    <main className="page" style={{ minHeight: '70dvh', justifyContent: 'center', textAlign: 'center' }} role="alert">
      <h1 className="display" style={{ fontSize: 26 }}>{save ? 'לא קיבלנו אישור מהשרת' : 'המסך לא נטען'}</h1>
      <p className="muted">{save ? 'ייתכן שזה נשמר בכל זאת. טען מחדש ובדוק לפני ששולחים שוב.' : 'השרת לא ענה בזמן או שהחיבור נקטע. שום דבר לא נמחק.'}</p>
      <button type="button" className="btn accent" onClick={retry}>נסה שוב</button>
    </main>
  );
}
