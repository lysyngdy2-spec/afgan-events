'use client';
import { useEffect, useState } from 'react';
import { savePushSubscription, removePushSubscription, testPush } from '@/app/actions';

// Push notifications on this phone: "you were added to an event, waiting for your answer".
// Full card on the "me" screen; `banner` is the small one-time ask on the home screen.
const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const DISMISS = 'afgan-push-later';
const SYNCED = 'afgan-push-synced';

function keyBytes(b64) {
  const s = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}
function isInstalled() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

// The service worker is only registered in production, so don't wait for it forever.
function swReady() {
  return Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 5000))]);
}

// loading | ios-install | unsupported | denied | off | on
function baseState() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && !isInstalled()) return 'ios-install';
  if (!supported || !KEY) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'check';
}

export default function PushToggle({ banner = false }) {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    let alive = true;
    const base = baseState();
    if (banner) setHidden(localStorage.getItem(DISMISS) === '1');
    if (base !== 'check') { setState(base); return; }
    (async () => {
      const reg = await swReady();
      if (!alive) return;
      if (!reg) { setState('unsupported'); return; }
      const sub = await reg.pushManager.getSubscription();
      if (!alive) return;
      if (sub && Notification.permission === 'granted') {
        setState('on');
        // Keep the server's copy current (subscriptions can be renewed by the browser), once a day.
        const last = Number(localStorage.getItem(SYNCED) || 0);
        if (Date.now() - last > 864e5) {
          savePushSubscription(sub.toJSON()).then((r) => { if (r?.ok) localStorage.setItem(SYNCED, String(Date.now())); }).catch(() => {});
        }
      } else setState('off');
    })().catch(() => alive && setState('unsupported'));
    return () => { alive = false; };
  }, [banner]);

  async function enable() {
    setBusy(true); setMsg('');
    try {
      // iOS only shows the permission prompt when it's asked straight from a tap, so this goes first.
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'denied' : 'off'); return; }
      const reg = await swReady();
      if (!reg) { setState('unsupported'); return; }
      const opts = { userVisibleOnly: true, applicationServerKey: keyBytes(KEY) };
      let sub = await reg.pushManager.getSubscription();
      try {
        sub = sub || await reg.pushManager.subscribe(opts);
      } catch {
        // An old subscription made with another key blocks a new one: drop it and try once more.
        await sub?.unsubscribe().catch(() => {});
        sub = await reg.pushManager.subscribe(opts);
      }
      const r = await savePushSubscription(sub.toJSON());
      if (r?.error) { setMsg(r.error); return; }
      localStorage.setItem(SYNCED, String(Date.now()));
      setState('on');
      if (banner) setMsg('מעולה. מעכשיו תקבל התראה כשמשבצים אותך.');
    } catch {
      setMsg('לא הצלחתי להפעיל. נסה שוב, או מתוך "אני".');
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setMsg('');
    try {
      const reg = await swReady();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe().catch(() => {});
      }
      localStorage.removeItem(SYNCED);
      setState('off');
    } catch (x) { setMsg(x.message); } finally { setBusy(false); }
  }

  async function test() {
    setBusy(true); setMsg('');
    try {
      const r = await testPush();
      setMsg(r?.error || 'נשלחה. אם היא לא הופיעה תוך כמה שניות, בדוק שההתראות של האפליקציה פתוחות בהגדרות הטלפון.');
    } catch (x) { setMsg(x.message); } finally { setBusy(false); }
  }

  if (banner) {
    if (msg && state === 'on') return <p className="small" style={{ color: 'var(--mint)' }} role="status">{msg}</p>;
    if (hidden || state !== 'off') return null;
    return (
      <div className="glass card" role="region" aria-label="התראות">
        <p style={{ fontWeight: 500 }}>לקבל התראה כשמשבצים אותך לאירוע?</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn accent" style={{ flex: 1 }} onClick={enable} disabled={busy}>{busy ? 'רגע…' : 'הפעל התראות'}</button>
          <button type="button" className="btn ghost" onClick={() => { localStorage.setItem(DISMISS, '1'); setHidden(true); }}>לא עכשיו</button>
        </div>
        {msg && <p className="small warn" role="status">{msg}</p>}
      </div>
    );
  }

  return (
    <section className="glass card" aria-label="התראות">
      <h2 style={{ fontSize: 18 }}>התראות לטלפון</h2>
      <p className="small muted">כשמשבצים אותך לאירוע חדש תקבל הודעה, למשל: "אלישי, חתונה בתאריך 12.12 ממתין לאישורך." לוחצים עליה ומגיעים ישר לאישור.</p>
      {state === 'loading' && <p className="small muted">בודק…</p>}
      {state === 'ios-install' && (
        <p className="small muted">
          <b style={{ color: 'var(--text)' }}>באייפון</b> התראות עובדות רק מהאפליקציה שעל מסך הבית: בספארי לוחצים על כפתור השיתוף, "הוספה למסך הבית", ואז פותחים את Afgan S&amp;L משם ונכנסים שוב למסך הזה.
        </p>
      )}
      {state === 'unsupported' && <p className="small muted">הדפדפן הזה לא תומך בהתראות. פתח את האפליקציה מהמסך הראשי של הטלפון (כרום באנדרואיד, ספארי באייפון).</p>}
      {state === 'denied' && <p className="small muted">ההתראות חסומות לאפליקציה. פותחים את הגדרות הטלפון, נכנסים ל-Afgan S&amp;L (באנדרואיד: דרך כרום, הגדרות אתרים) ומאשרים התראות. אחר כך חוזרים לכאן.</p>}
      {state === 'off' && <button type="button" className="btn accent" onClick={enable} disabled={busy}>{busy ? 'רגע…' : 'הפעל התראות'}</button>}
      {state === 'on' && (
        <>
          <p className="small" style={{ color: 'var(--mint)' }}>ההתראות פעילות בטלפון הזה.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn ghost" style={{ flex: 1 }} onClick={test} disabled={busy}>שלח לי התראת בדיקה</button>
            <button type="button" className="btn ghost" onClick={disable} disabled={busy}>כבה</button>
          </div>
        </>
      )}
      {msg && <p className="small muted" role="status">{msg}</p>}
    </section>
  );
}
