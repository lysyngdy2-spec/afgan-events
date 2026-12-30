'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import Stack, { useOpen } from './Stack';
import './claude-guide.css';

// How to connect Claude, one step at a time, with a drawing of what to press there.
// The step is kept while the person is away in Claude's tab. Once Claude is connected the page
// notices by itself when they come back.
const KEEP = 'afgan-claude-step';
const FIRST = 'מה האירועים הקרובים באפליקציה של אפגן?';
const En = ({ children }) => <b dir="ltr" className="cg-en">{children}</b>;

const STEPS = [
  { title: 'מעתיקים את הכתובת', text: 'זו הכתובת של האפליקציה. עוד רגע מדביקים אותה בקלוד.', Scene: Address },
  { title: 'מוסיפים חיבור בקלוד', text: <>פותחים את קלוד, לוחצים <En>Add</En> ואז <En>Add custom connector</En>.</>, Scene: Add },
  { title: 'מדביקים את הכתובת', text: <>מדביקים, לוחצים <En>Continue</En> ואז <En>Add</En>. את שאר השדות משאירים כמו שהם.</>, Scene: Paste },
  { title: 'מתחברים ומאשרים', text: <>לוחצים <En>Connect</En>, נכנסים עם הגוגל של האפליקציה ולוחצים "חבר את קלוד". אם הכניסה נפתחה לבד, ממשיכים ממנה.</>, Scene: Connect },
];

const HELP = [
  [<>אין לי <En>Add custom connector</En></>, 'בחשבון קלוד של צוות או חברה רק הבעלים יכול להוסיף חיבור. בחשבון חינמי אפשר חיבור אחד כזה.'],
  ['החשבון לא מזוהה', 'בכניסה בוחרים את אותו חשבון גוגל שאיתו נכנסים לאפליקציה.'],
  ['כתוב שהבקשה פגה', <>חוזרים לקלוד ולוחצים שוב <En>Connect</En>.</>],
  ['קלוד לא מכיר את האירועים', <>בשיחה לוחצים על <En>+</En>, ואז <En>Connectors</En>, ומדליקים את החיבור של אפגן.</>],
  ['קלוד מבקש אישור', 'זה תקין. קוראים מה הוא עומד לעשות, ואם זה נכון מאשרים.'],
];

function useCopy() {
  const [said, setSaid] = useState('');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (text) => {
    let done = true;
    try { await navigator.clipboard.writeText(text); } catch { done = false; }
    setSaid(done ? 'הועתק' : 'לא הועתק, מסמנים ומעתיקים ידנית');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(''), 2500);
    return done;
  };
  return [said, copy];
}

export default function ClaudeGuide({ address, connected, examples, disconnect }) {
  const router = useRouter();
  const piles = useOpen('claude');
  // The next time Claude is connected, "disconnect" should not be standing open.
  const close = piles[1];
  useEffect(() => { if (!connected) close(null); }, [connected]); // eslint-disable-line
  // Back from Claude's tab: see whether the connection is there now.
  useEffect(() => {
    if (connected) { try { sessionStorage.removeItem(KEEP); } catch {} return; }
    const back = () => { if (document.visibilityState === 'visible') router.refresh(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); };
  }, [connected, router]);

  return (
    <>
      {connected ? <Done /> : <Steps address={address} />}
      <div className="piles">
        <Stack id="say" state={piles} title="מה אפשר להגיד לו" sub="דוגמאות למשפטים">
          <ul className="r-text cg-list">{examples.map((x) => <li key={x}>"{x}"</li>)}</ul>
        </Stack>
        <Stack id="help" state={piles} title="משהו נתקע?" sub="פתרונות לתקלות נפוצות">
          <dl className="r-text cg-help">{HELP.map(([q, a], i) => <div key={i}><dt>{q}</dt><dd>{a}</dd></div>)}</dl>
        </Stack>
        {connected && (
          <Stack id="off" state={piles} title="ניתוק" sub="קלוד יפסיק לראות את האפליקציה">
            <form action={disconnect} className="r-form"><button className="btn ghost" style={{ width: '100%' }}>נתק את קלוד</button></form>
          </Stack>
        )}
      </div>
    </>
  );
}

function Steps({ address }) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const [did, setDid] = useState({});
  const [said, copy] = useCopy();
  const [checking, check] = useTransition();
  const [missing, setMissing] = useState(false);
  const [failed, setFailed] = useState(false); // then the address is shown, to copy by hand
  useEffect(() => { try { setI(Math.min(STEPS.length - 1, Math.max(0, Number(sessionStorage.getItem(KEEP)) || 0))); } catch {} }, []);
  const go = (d) => {
    const to = Math.max(0, Math.min(STEPS.length - 1, i + d));
    setDir(d); setI(to); setMissing(false);
    try { sessionStorage.setItem(KEEP, String(to)); } catch {}
  };
  const mark = () => setDid((x) => ({ ...x, [i]: true }));
  const S = STEPS[i];
  const last = i === STEPS.length - 1;
  // Until the step's own button was pressed it is the bright one, and then "next" is.
  const todo = i < 2 && !did[i];
  return (
    <>
      <Phone />
      <section className="glass card cg" aria-label="איך מחברים">
        <div className="tour-dots" aria-hidden="true">{STEPS.map((_, j) => <span key={j} className={j === i ? 'on' : j < i ? 'past' : ''} />)}</div>
        <div key={i} className={`cg-body ${dir > 0 ? 'fwd' : 'back'}`}>
          <div className="tour-scene cg-scene" aria-hidden="true"><S.Scene address={address} /></div>
          <h2>{S.title}</h2>
          <p className="muted">{S.text}</p>
        </div>
        <p className="sr-only" aria-live="polite">שלב {i + 1} מתוך {STEPS.length}</p>
        {i === 0 && (
          <>
            {failed && <code dir="ltr" className="cg-address">{address}</code>}
            <button type="button" className={`btn full ${todo ? 'accent' : 'ghost'}`} aria-live="polite" onClick={async () => { const done = await copy(address); setFailed(!done); if (done) mark(); }}>{said || 'העתק כתובת'}</button>
          </>
        )}
        {i === 1 && <a className={`btn full ${todo ? 'accent' : 'ghost'}`} href="https://claude.ai/customize/connectors" target="_blank" rel="noopener" onClick={mark}>פתח את קלוד</a>}
        {i === 2 && <button type="button" className="btn ghost full" aria-live="polite" onClick={() => copy(address)}>{said || 'העתק שוב את הכתובת'}</button>}
        {missing && !checking && <p className="small warn" role="status">עוד לא רואים חיבור. בקלוד לוחצים <En>Connect</En> ומאשרים, ואז חוזרים לכאן.</p>}
        <div className="row cg-move">
          {i > 0 && <button type="button" className="btn ghost" onClick={() => go(-1)}>הקודם</button>}
          {last
            ? <button type="button" className="btn accent" disabled={checking} onClick={() => check(() => { setMissing(true); router.refresh(); })}>{checking ? 'בודק' : 'סיימתי, תבדוק'}</button>
            : <button type="button" className={`btn ${todo ? 'ghost' : 'accent'}`} onClick={() => go(1)}>הבא</button>}
        </div>
      </section>
    </>
  );
}

// Claude's own guide names the web and the computer app as the way to add a connector.
function Phone() {
  const [said, copy] = useCopy();
  const send = async () => {
    const url = `${window.location.origin}/claude`;
    if (navigator.share) {
      try { await navigator.share({ title: 'חיבור לקלוד', url }); return; } catch (x) { if (x?.name === 'AbortError') return; }
    }
    copy(url);
  };
  return (
    <section className="cg-pc">
      <p>מחברים פעם אחת, מהמחשב. אחר כך זה עובד גם בקלוד בטלפון.</p>
      <button type="button" className="btn ghost" aria-live="polite" onClick={send}>{said || 'שלח את הקישור למחשב'}</button>
    </section>
  );
}

function Done() {
  const [said, copy] = useCopy();
  return (
    <section className="glass card cg">
      <div className="row"><h2>קלוד מחובר</h2><span className="dot" style={{ background: 'var(--mint)' }} /></div>
      <p className="muted">פותחים שיחה חדשה בקלוד, במחשב או בטלפון, ושואלים:</p>
      <p className="cg-ask">{FIRST}</p>
      <button type="button" className="btn accent full" aria-live="polite" onClick={() => copy(FIRST)}>{said || 'העתק את השאלה'}</button>
      <a className="btn ghost full" href="https://claude.ai/new" target="_blank" rel="noopener">פתח שיחה בקלוד</a>
    </section>
  );
}

// ---- drawings. Plain boxes with the exact words that appear in Claude, not a copy of its look.
function Address({ address }) {
  return <div className="cg-mock"><span className="cg-field" dir="ltr">{address.replace(/^https?:\/\//, '')}</span><span className="cg-btn hit">העתק</span></div>;
}
function Add() {
  return (
    <div className="cg-mock" dir="ltr">
      <div className="row"><b>Connectors</b><span className="cg-btn hit one">+ Add</span></div>
      <div className="cg-menu"><i /><span className="hit two">Add custom connector</span></div>
    </div>
  );
}
function Paste({ address }) {
  return (
    <div className="cg-mock" dir="ltr">
      <b>Add custom connector</b>
      <span className="cg-field typed">{address.replace(/^https?:\/\//, '')}</span>
      <div className="cg-pair"><span className="cg-btn hit one">Continue</span><span className="cg-btn hit two">Add</span></div>
    </div>
  );
}
function Connect() {
  return (
    <div className="cg-mock">
      <div className="row" dir="ltr"><b>Afgan S&amp;L</b><span className="cg-btn hit one">Connect</span></div>
      <div className="cg-ok"><span>לחבר את קלוד?</span><span className="cg-btn yellow hit two">חבר את קלוד</span></div>
    </div>
  );
}
