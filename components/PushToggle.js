'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { savePushSubscription, removePushSubscription, testPush } from '@/app/actions';

// Push notifications on this phone: "you were added to an event, waiting for your answer", and a
// reminder to leave two and a half hours before it.
// Full card on the "me" screen; `banner` is the small ask on the home screen, on every phone that isn't
// connected yet, with what to do on that phone.
const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const DISMISS = 'afgan-push-later';     // when "not now" was tapped; asked again after a week
const LATER_MS = 7 * 864e5;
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

// Web push on iPhone exists from iOS 16.4, and only in an app opened from the home screen.
function oldIOS() {
  const v = navigator.userAgent.match(/OS (\d+)_(\d+)/);
  return Boolean(v) && (Number(v[1]) < 16 || (Number(v[1]) === 16 && Number(v[2]) < 4));
}

// loading | ios-install | ios-old | unsupported | denied | off | on
function baseState() {
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && oldIOS()) return 'ios-old';
  if (isIOS() && !isInstalled()) return 'ios-install';
  if (!supported && isIOS()) return 'ios-old';
  if (!supported || !KEY) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'check';
}

const Step = ({ children }) => <b style={{ color: 'var(--text)' }}>{children}</b>;
// Why this phone can't be connected with one tap, and what to do about it.
function Help({ state }) {
  if (state === 'ios-install') {
    return (
      <>
        <p className="small muted">באייפון התראות עובדות רק מהאפליקציה שעל מסך הבית. עושים את זה פעם אחת:</p>
        <ol className="small muted" style={{ paddingInlineStart: 20, display: 'grid', gap: 6 }}>
          <li>לוחצים על <Step>שיתוף</Step> (ריבוע עם חץ למעלה). אם הוא לא מופיע, קודם על שלוש הנקודות.</li>
          <li>בוחרים <Step>הוספה למסך הבית</Step> ואז <Step>הוסף</Step>. אם מופיע מתג Open as Web App, משאירים אותו פעיל.</li>
          <li>פותחים את Afgan S&amp;L מהאייקון החדש ומתחברים.</li>
          <li>לוחצים שם על <Step>הפעל התראות</Step> ומאשרים.</li>
        </ol>
      </>
    );
  }
  if (state === 'ios-old') return <p className="small muted">באייפון התראות עובדות מגרסה iOS 16.4 ומעלה. מעדכנים ב<Step>הגדרות, כללי, עדכון תוכנה</Step>. אייפון שאין לו עדכון כזה לא יכול לקבל התראות מהאפליקציה, אבל חיבור ליומן (במסך הפרופיל) נותן תזכורות לכל אירוע.</p>;
  if (state === 'denied') {
    return isIOS()
      ? <p className="small muted">ההתראות חסומות באייפון הזה. נכנסים ל<Step>הגדרות, התראות, Afgan S&amp;L</Step>, מפעילים וחוזרים לכאן. אם האפליקציה לא ברשימה, מוחקים אותה ממסך הבית ומוסיפים שוב.</p>
      : <p className="small muted">ההתראות חסומות בטלפון הזה. לוחצים לחיצה ארוכה על האייקון של Afgan S&amp;L, ואז <Step>פרטי האפליקציה, התראות</Step>, מפעילים וחוזרים לכאן. אם נכנסים דרך הדפדפן: בכרום, <Step>הגדרות, הגדרות אתרים, התראות</Step>.</p>;
  }
  return <p className="small muted">הדפדפן הזה לא תומך בהתראות. באנדרואיד פותחים את האפליקציה ב<Step>כרום</Step>, ולא מתוך וואטסאפ או אפליקציה אחרת.</p>;
}
const HELP = ['ios-install', 'ios-old', 'denied', 'unsupported'];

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
        // Prove it works: a real notification lands on this phone right away.
        if (tapped.current) {
          tapped.current = false;
          const r = await testPush().catch(() => null);
          setMsg(r?.ok ? 'שלחנו לך עכשיו התראת ניסיון. אם היא לא הופיעה תוך דקה, בדוק שהטלפון לא על "נא לא להפריע".' : 'הטלפון מחובר, אבל התראת הניסיון לא יצאה. נסה "שלח לי התראת בדיקה" במסך הפרופיל.');
        }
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
    if (banner) setHidden(localStorage.getItem(OFF) === '1' || Date.now() - Number(localStorage.getItem(DISMISS) || 0) < LATER_MS);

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
    if (tried && state === 'on') return <p className="small" style={{ color: 'var(--mint)' }} role="status">מעולה, ההתראות פעילות. {msg}</p>;
    const help = HELP.includes(state);
    // Reconnecting by itself (already allowed): nothing to ask.
    if ((hidden && !tried) || (state !== 'off' && !help) || (busy && !tried)) return null;
    const later = () => { localStorage.setItem(DISMISS, String(Date.now())); setHidden(true); setTried(false); };
    return (
      <div className="glass card" role="region" aria-label="התראות">
        <p style={{ fontWeight: 500 }}>לקבל התראה כשמשבצים אותך, ותזכורת לצאת לאירוע?</p>
        {help ? (
          <>
            <div role="status"><Help state={state} /></div>
            <button type="button" className="btn ghost" onClick={later}>לא עכשיו</button>
          </>
        ) : (
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn accent" style={{ flex: 1 }} onClick={enable} disabled={busy}>{busy ? 'רגע…' : 'הפעל התראות'}</button>
            <button type="button" className="btn ghost" onClick={later}>לא עכשיו</button>
          </div>
        )}
        {asking && <p className="small muted" role="status">{askingNote}</p>}
        {msg && <p className="small warn" role="status">{msg}</p>}
      </div>
    );
  }

  return (
    <section className="glass card" aria-label="התראות">
      <h2 style={{ fontSize: 18 }}>התראות לטלפון</h2>
      <p className="small muted">כשמשבצים אותך לאירוע חדש תקבל הודעה, למשל: "אלישי, חתונה בתאריך 12.12 ממתין לאישורך." לוחצים עליה ומגיעים ישר לאישור. שעתיים וחצי לפני ההקמה תקבל גם תזכורת לצאת.</p>
      {state === 'loading' && <p className="small muted">בודק…</p>}
      {HELP.includes(state) && <Help state={state} />}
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
