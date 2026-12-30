'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import ClaudeTour, { Ask, En, FIRST, KEEP, Talk } from './ClaudeTour';
import Stack, { useOpen } from './Stack';
import { useCopy } from './useCopy';
import './claude-guide.css';

// The Claude screen. Someone who isn't connected gets the moving tour (ClaudeTour) right away; closing it
// leaves this page, to start again from. The step is kept while they are away in Claude's tab, and once
// Claude is connected the page notices by itself when they come back.
const CLOSED = 'afgan-claude-closed';

const HELP = [
  [<>אין לי <En>Add custom connector</En></>, 'בחשבון קלוד של צוות או חברה רק הבעלים יכול להוסיף חיבור. בחשבון חינמי אפשר חיבור אחד כזה.'],
  ['החשבון לא מזוהה', 'בכניסה בוחרים את אותו חשבון גוגל שאיתו נכנסים לאפליקציה.'],
  ['כתוב שהבקשה פגה', <>חוזרים לקלוד ולוחצים שוב <En>Connect</En>.</>],
  ['קלוד לא מכיר את האירועים', <>בשיחה לוחצים על <En>+</En>, ואז <En>Connectors</En>, ומדליקים את החיבור של אפגן.</>],
  ['קלוד מבקש אישור', 'זה תקין. קוראים מה הוא עומד לעשות, ואם זה נכון מאשרים.'],
];

export default function ClaudeGuide({ address, connected, canEdit, examples, disconnect }) {
  const router = useRouter();
  const piles = useOpen('claude');
  const [said, copy] = useCopy();
  const [tour, setTour] = useState(null); // the step it opens on, or null when closed
  // The next time Claude is connected, "disconnect" should not be standing open.
  const close = piles[1];
  useEffect(() => { if (!connected) close(null); }, [connected]); // eslint-disable-line
  useEffect(() => {
    if (connected) return;
    try {
      // Someone new gets the app's own tour first, never two at once.
      const met = Object.keys(localStorage).some((k) => k.startsWith('afgan-tour-v1:'));
      if (met && !sessionStorage.getItem(CLOSED)) setTour(kept());
    } catch {}
  }, []); // eslint-disable-line
  // Back from Claude's tab: see whether the connection is there now.
  useEffect(() => {
    if (connected) { try { sessionStorage.removeItem(KEEP); } catch {} return; }
    const back = () => { if (document.visibilityState === 'visible') router.refresh(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('focus', back); };
  }, [connected, router]);

  const open = () => setTour(connected ? 0 : kept());
  const shut = () => { try { sessionStorage.setItem(CLOSED, '1'); } catch {} setTour(null); };
  const Scene = canEdit ? Talk : Ask;
  return (
    <>
      {connected ? (
        <section className="glass card cg">
          <div className="row"><h2>קלוד מחובר</h2><span className="dot" style={{ background: 'var(--mint)' }} /></div>
          <p className="muted">פותחים שיחה חדשה בקלוד, במחשב או בטלפון, ושואלים:</p>
          <p className="cg-ask">{FIRST}</p>
          <button type="button" className="btn accent full" aria-live="polite" onClick={() => copy(FIRST)}>{said || 'העתק את השאלה'}</button>
          <a className="btn ghost full" href="https://claude.ai/new" target="_blank" rel="noopener">פתח שיחה בקלוד</a>
          <button type="button" className="btn ghost full" onClick={open}>ההדרכה לחיבור</button>
        </section>
      ) : (
        <section className="glass card cg">
          <div className="tour-scene" aria-hidden="true">{tour === null && <Scene />}</div>
          <h2>מחברים פעם אחת, מהמחשב</h2>
          <p className="muted">אחר כך זה עובד גם בקלוד בטלפון.</p>
          <button type="button" className="btn accent full" onClick={open}>הראה לי איך</button>
        </section>
      )}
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
      {tour !== null && <ClaudeTour address={address} connected={connected} canEdit={canEdit} start={tour} onClose={shut} />}
    </>
  );
}

function kept() {
  try { return Math.max(0, Number(sessionStorage.getItem(KEEP)) || 0); } catch { return 0; }
}
