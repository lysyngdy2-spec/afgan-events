'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { savePushSubscription, removePushSubscription, testPush } from '@/app/actions';

// Push notifications on this phone: "you were added to an event, waiting for your answer".
// Full card on the "me" screen; `banner` is the small one-time ask on the home screen.
const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const DISMISS = 'afgan-push-later';
const SYNCED = 'afgan-push-synced';
const OFF = 'afgan-push-off';           // turned off by hand on this phone: don't turn it back on by itself
const ENDPOINT = 'afgan-push-endpoint'; // the address the server has for this phone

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

// The phone's push service can hang without ever answering, so every step has a limit.
function limit(promise, ms) {
  let t;
  const late = new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('timeout'), { name: 'Timeout' })), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(t));
}

// Registering again is harmless (AppRuntime does it too), and covers a phone where that one failed.
// In development there is no service worker.
async function swReady() {
  if (process.env.NODE_ENV !== 'production') return null;
  await limit(navigator.serviceWorker.register('/sw.js'), 10000);
  return limit(navigator.serviceWorker.ready, 10000);
}

// Browsers that don't tell which key they used count as the same.
function sameKey(sub, key) {
  const used = sub.options?.applicationServerKey;
  if (!used) return true;
  const a = new Uint8Array(used);
  return a.length === key.length && a.every((v, i) => v === key[i]);
}

// Subscribes this phone and saves it on the server. Permission must already be granted.
async function connect() {
  const reg = await swReady();
  if (!reg) throw Object.assign(new Error('no service worker'), { name: 'NoWorker' });
  const opts = { userVisibleOnly: true, applicationServerKey: keyBytes(KEY) };
  const fresh = () => limit(reg.pushManager.subscribe(opts), 15000);
  let sub = await reg.pushManager.getSubscription();
  // Made with another server key: nothing we send would arrive, so replace it.
  if (sub && !sameKey(sub, opts.applicationServerKey)) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) {
    // The first try after an install can fail for a moment: once more before giving up.
    try { sub = await fresh(); } catch (x) { if (x.name === 'NotAllowedError' || x.name === 'Timeout') throw x; sub = await fresh(); }
  }
  let r = await savePushSubscription(sub.toJSON());
  if (r?.taken) {
    // This phone's address is saved under someone else who used the app here: get a new one.
    await sub.unsubscribe().catch(() => {});
    sub = await fresh();
    r = await savePushSubscription(sub.toJSON());
  }
  if (!r?.ok) throw Object.assign(new Error(r?.error || 'save'), { name: 'Save' });
  // The phone got a new address: forget the old one, or it may get every message twice.
  const old = localStorage.getItem(ENDPOINT);
  if (old && old !== sub.endpoint) removePushSubscription(old).catch(() => {});
  localStorage.setItem(ENDPOINT, sub.endpoint);
  localStorage.setItem(SYNCED, String(Date.now()));
  localStorage.removeItem(OFF);
}

// loading | ios-install | unsupported | denied | off | on
function baseState() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && !isInstalled()) return 'ios-install';
  if (!supported || !KEY) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'check';
}

const UnsupportedHelp = () => <p className="small muted">הדפדפן הזה לא תומך בהתראות. פתח את האפליקציה מהמסך הראשי של הטלפון (כרום באנדרואיד, ספארי באייפון).</p>;
const DeniedHelp = () => <p className="small muted">ההתראות חסומות בטלפון הזה, ורק בהגדרות אפשר לפתוח אותן. <b style={{ color: 'var(--text)' }}>אנדרואיד:</b> לחיצה ארוכה על האייקון של Afgan S&amp;L, פרטי האפליקציה, התראות, ומפעילים. <b style={{ color: 'var(--text)' }}>אייפון:</b> הגדרות, התראות, Afgan S&amp;L, ומפעילים. אחר כך חוזרים לכאן וזה יתחבר לבד.</p>;

export default function PushToggle({ banner = false }) {
  const [state, setState] = useState('loading');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [hidden, setHidden] = useState(true);
  const [asking, setAsking] = useState(false);   // the phone's own "allow?" prompt is up
  const [tried, setTried] = useState(false);     // tapped in this visit: always say how it ended
  const running = useRef(null);
  const tapped = useRef(false);

  // One connection at a time: the tap and the permission listener can both get here.
  const turnOn = useCallback(() => {
    running.current ||= (async () => {
      setBusy(true); setMsg('');
      try {
        await connect();
        setState('on');
      } catch (x) {
        setState('off');
        // Only after a tap: reconnecting by itself fails quietly and is tried again next time.
        // The short code makes a screenshot from a worker's phone enough to tell what failed.
        if (tapped.current) setMsg(`לא הצלחתי להפעיל את ההתראות. בדוק שיש קליטה ונסה שוב. (קוד: ${x?.name || 'Error'})`);
      } finally { setBusy(false); running.current = null; }
    })();
    return running.current;
  }, []);

  useEffect(() => {
    let alive = true, status = null;
    if (banner) setHidden(localStorage.getItem(DISMISS) === '1');

    // Reads what the phone says now. Also runs when the answer changes later: on Android the
    // "allow?" prompt can close by itself, and the person allows it afterwards from the settings.
    const check = async () => {
      const base = baseState();
      if (base !== 'check') { setState(base); return; }
      if (Notification.permission !== 'granted') { setState('off'); return; }
      if (running.current) return;
      const sub = await limit(navigator.serviceWorker.ready, 10000)
        .then((reg) => reg.pushManager.getSubscription()).catch(() => null);
      if (!alive) return;
      // Turned off by hand stays off, even if the phone kept its subscription.
      if (localStorage.getItem(OFF) === '1') { setState('off'); return; }
      if (sub) setState('on');
      // Allowed, but this phone isn't connected (the last try broke off, or an iPhone dropped it):
      // connect without asking again. A connected phone is only re-saved once a day.
      const last = Number(localStorage.getItem(SYNCED) || 0);
      if (running.current) return;
      if (!sub) turnOn();
      else if (Date.now() - last > 864e5) running.current = connect().catch(() => {}).finally(() => { running.current = null; });
    };
    const recheck = () => { if (alive && document.visibilityState === 'visible') check().catch(() => {}); };
    check().catch(() => alive && setState('unsupported'));
    document.addEventListener('visibilitychange', recheck);
    navigator.permissions?.query({ name: 'notifications' }).then((p) => {
      if (!alive) return;
      status = p;
      p.addEventListener?.('change', recheck);
    }).catch(() => {});
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', recheck);
      status?.removeEventListener?.('change', recheck);
    };
  }, [banner, turnOn]);

  async function enable() {
    tapped.current = true;
    setTried(true); setBusy(true); setAsking(true); setMsg('');
    let perm;
    try {
      // iOS only shows the permission prompt when it's asked straight from a tap, so this goes first.
      perm = await Notification.requestPermission();
    } catch { perm = Notification.permission; }
    setAsking(false);
    if (perm === 'granted') { await turnOn(); return; }
    setBusy(false);
    if (perm === 'denied') { setState('denied'); return; }
    // 'default': the prompt closed with no answer. Chrome on Android (155+) shows a small one that
    // goes away by itself, so without this message the tap looks like it did nothing.
    setState('off');
    setMsg('הטלפון עוד לא קיבל אישור. לחץ שוב על "הפעל התראות", ובהודעה הקטנה שהטלפון מקפיץ לחץ על אישור (Allow) לפני שהיא נעלמת.');
  }

  async function disable() {
    setBusy(true); setMsg('');
    try {
      await running.current; // the daily re-save would put this phone back on the server
      const reg = await swReady();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe().catch(() => {});
      }
      localStorage.removeItem(SYNCED);
      localStorage.removeItem(ENDPOINT);
      localStorage.setItem(OFF, '1');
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

  const askingNote = 'הטלפון שואל עכשיו אם לאשר התראות. לחץ על אישור (Allow).';

  if (banner) {
    if (tried && state === 'on') return <p className="small" style={{ color: 'var(--mint)' }} role="status">מעולה. מעכשיו תקבל התראה כשמשבצים אותך.</p>;
    if (tried && (state === 'denied' || state === 'unsupported')) {
      return <div className="glass card" role="status"><p style={{ fontWeight: 500 }}>ההתראות עוד לא פעילות</p>{state === 'denied' ? <DeniedHelp /> : <UnsupportedHelp />}</div>;
    }
    // Reconnecting by itself (already allowed): nothing to ask.
    if (hidden || state !== 'off' || (busy && !tried)) return null;
    return (
      <div className="glass card" role="region" aria-label="התראות">
        <p style={{ fontWeight: 500 }}>לקבל התראה כשמשבצים אותך לאירוע?</p>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn accent" style={{ flex: 1 }} onClick={enable} disabled={busy}>{busy ? 'רגע…' : 'הפעל התראות'}</button>
          <button type="button" className="btn ghost" onClick={() => { localStorage.setItem(DISMISS, '1'); setHidden(true); }}>לא עכשיו</button>
        </div>
        {asking && <p className="small muted" role="status">{askingNote}</p>}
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
      {state === 'unsupported' && <UnsupportedHelp />}
      {state === 'denied' && <DeniedHelp />}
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
      {asking && <p className="small muted" role="status">{askingNote}</p>}
      {msg && <p className="small muted" role="status">{msg}</p>}
    </section>
  );
}
