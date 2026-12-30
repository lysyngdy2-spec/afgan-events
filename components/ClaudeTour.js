'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import TourSheet from './TourSheet';
import { useCopy } from './useCopy';
import './claude-tour.css';

// Connecting Claude, in the same moving form as the app's own tour. Every scene plays the whole move
// of its step, and the button under it does the real thing. The scenes are plain boxes with the exact
// words that appear in Claude, not a copy of its look.
export const KEEP = 'afgan-claude-step';
export const FIRST = 'מה האירועים הקרובים באפליקציה של אפגן?';
export const En = ({ children }) => <b dir="ltr" className="cg-en">{children}</b>;
const SLIDES = ['talk', 'copy', 'add', 'paste', 'connect', 'done'];
const DONE = SLIDES.length - 1;

export default function ClaudeTour({ address, connected, canEdit, start = 0, onClose }) {
  const router = useRouter();
  const [i, setI] = useState(connected ? 0 : Math.min(start, DONE - 1));
  const [dir, setDir] = useState(1);
  const [did, setDid] = useState({});
  const [said, copy] = useCopy();
  const [failed, setFailed] = useState(false); // then the address is shown, to copy by hand
  const [missing, setMissing] = useState(false);
  const [checking, check] = useTransition();
  const [was, setWas] = useState(connected);
  // Connected while the tour is open: straight to the end.
  if (connected !== was) { setWas(connected); if (connected) { setDir(1); setI(DONE); } }

  useEffect(() => { if (!connected) try { sessionStorage.setItem(KEEP, String(i)); } catch {} }, [i, connected]);

  const max = connected ? DONE : DONE - 1;
  const go = (d) => { setDir(d); setMissing(false); setI((x) => Math.max(0, Math.min(max, x + d))); };
  const mark = () => setDid((x) => ({ ...x, [i]: true }));
  const id = SLIDES[i];
  const short = address.replace(/^https?:\/\//, '');
  const link = async () => {
    const url = `${window.location.origin}/claude`;
    if (navigator.share) {
      try { await navigator.share({ title: 'חיבור לקלוד', url }); return; } catch (x) { if (x?.name === 'AbortError') return; }
    }
    copy(url);
  };
  // Until the step's own button was pressed it is the bright one, and then "next" is.
  const todo = !connected && (id === 'copy' || id === 'add') && !did[i];
  const main = `btn full ${todo ? 'accent' : 'ghost'}`;

  const S = {
    talk: {
      title: canEdit ? 'אירוע חדש? אומרים לקלוד' : 'שואלים את קלוד על האירועים',
      text: `${canEdit ? 'הוא שומר את האירוע והצוות מקבל התראה.' : 'הוא רואה את האירועים שלך ועונה.'} מחברים פעם אחת, מהמחשב.`,
      scene: canEdit ? <Talk /> : <Ask />,
      // Claude's own guide names the web and the computer app as the way to add a connector.
      extra: <button type="button" className="btn ghost full ct-phone" aria-live="polite" onClick={link}>{said || 'שלח את הקישור למחשב'}</button>,
    },
    copy: {
      title: 'מעתיקים את הכתובת', text: 'זו הכתובת של האפליקציה. עוד רגע מדביקים אותה בקלוד.', scene: <Copy short={short} />,
      extra: (
        <>
          {failed && <code dir="ltr" className="cg-address">{address}</code>}
          <button type="button" className={main} aria-live="polite" onClick={async () => { const done = await copy(address); setFailed(!done); if (done) mark(); }}>{said || 'העתק כתובת'}</button>
        </>
      ),
    },
    add: {
      title: 'מוסיפים חיבור בקלוד', text: <>פותחים את קלוד, לוחצים <En>Add</En> ואז <En>Add custom connector</En>.</>, scene: <Add />,
      extra: <a className={main} href="https://claude.ai/customize/connectors" target="_blank" rel="noopener" onClick={mark}>פתח את קלוד</a>,
    },
    paste: {
      title: 'מדביקים את הכתובת', text: <>מדביקים, לוחצים <En>Continue</En> ואז <En>Add</En>. את שאר השדות משאירים כמו שהם.</>, scene: <Paste short={short} />,
      extra: <button type="button" className="btn ghost full" aria-live="polite" onClick={() => copy(address)}>{said || 'העתק שוב את הכתובת'}</button>,
    },
    connect: {
      title: 'מתחברים ומאשרים', text: <>לוחצים <En>Connect</En>, נכנסים עם הגוגל של האפליקציה ולוחצים "חבר את קלוד". אם הכניסה נפתחה לבד, ממשיכים ממנה.</>, scene: <Connect />,
      extra: missing && !checking && <p className="small warn" role="status">עוד לא רואים חיבור. בקלוד לוחצים <En>Connect</En> ומאשרים, ואז חוזרים לכאן.</p>,
    },
    done: {
      title: 'קלוד מחובר', text: 'פותחים שיחה חדשה בקלוד, במחשב או בטלפון, ושואלים אותו שאלה ראשונה.', scene: <Go />,
      extra: <button type="button" className="btn ghost full" aria-live="polite" onClick={() => copy(FIRST)}>{said || 'העתק שאלה ראשונה'}</button>,
    },
  }[id];

  return createPortal(
    <TourSheet slides={SLIDES} i={i} dir={dir} go={go} onClose={onClose} closeLabel={id !== 'done' && 'סגור'} {...S}>
      {id === 'done'
        ? <button type="button" className="btn accent" style={{ flex: 1 }} onClick={onClose}>סיימתי</button>
        : id === 'connect' && !connected
          ? <button type="button" className="btn accent" style={{ flex: 1 }} disabled={checking} onClick={() => check(() => { setMissing(true); router.refresh(); })}>{checking ? 'בודק' : 'סיימתי, תבדוק'}</button>
          : <button type="button" className={`btn ${todo ? 'ghost' : ''}`} style={{ flex: 1 }} onClick={() => go(1)}>הבא</button>}
    </TourSheet>,
    document.body,
  );
}

// ---- scenes. Each is one loop on a 300x208 stage, so the finger always lands on the button.
const Finger = () => <i className="ck-f" />;

export function Talk() {
  return (
    <div className="ck ck-talk">
      <p className="me"><span>יש חתונה ב-12.1 בקיסריה,</span><span>מ-19:00 עד 01:00, עם לידור</span></p>
      <p className="dots"><i /><i /><i /></p>
      <div className="ev"><span className="d"><b>12</b>ינואר</span><span className="t"><b>חתונה בקיסריה</b><bdi>19:00 עד 01:00</bdi></span></div>
      <p className="ok">✓ לידור קיבל התראה</p>
    </div>
  );
}
export function Ask() {
  return (
    <div className="ck ck-talk">
      <p className="me"><span>מה האירוע הבא שלי?</span></p>
      <p className="dots"><i /><i /><i /></p>
      <div className="ev"><span className="d"><b>12</b>ינואר</span><span className="t"><b>חתונה בקיסריה</b><bdi>19:00 עד 01:00</bdi></span></div>
    </div>
  );
}
function Copy({ short }) {
  return (
    <div className="ck ck-copy">
      <span className="field" dir="ltr">{short}</span>
      <span className="ghosted" dir="ltr">{short}</span>
      <span className="key"><b className="a">העתק</b><b className="b">✓ הועתק</b></span>
      <Finger />
    </div>
  );
}
function Add() {
  return (
    <div className="ck ck-add" dir="ltr">
      <div className="win"><b>Connectors</b><i className="l1" /><i className="l2" /><i className="l3" /></div>
      <span className="key">+ Add</span>
      <div className="menu"><i /><span>Add custom connector</span></div>
      <Finger />
    </div>
  );
}
function Paste({ short }) {
  return (
    <div className="ck ck-paste" dir="ltr">
      <div className="win"><b>Add custom connector</b></div>
      <span className="field"><span>{short}</span></span>
      <span className="name">Afgan S&amp;L</span>
      <span className="key"><b className="a">Continue</b><b className="b">Add</b></span>
      <Finger />
    </div>
  );
}
function Connect() {
  return (
    <div className="ck ck-con" dir="ltr">
      <div className="win"><b>Afgan S&amp;L</b></div>
      <span className="key"><b className="a">Connect</b><b className="b" dir="rtl">✓ מחובר</b></span>
      <div className="ask" dir="rtl"><b>לחבר את קלוד?</b><span>חבר את קלוד</span></div>
      <p className="fin" dir="rtl">קלוד מכיר את האירועים</p>
      <Finger />
    </div>
  );
}
function Go() {
  return <div className="sc-go ct-end"><span className="ring" /><span className="ring r2" /><span className="check">✓</span></div>;
}
