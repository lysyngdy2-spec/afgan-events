'use client';
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import PresetCard from './PresetCard';

// The first screen is just a list of saved specs. The form (with the isometric stage) and the
// rider reader are loaded right after it shows, while the phone is idle, so the screen opens
// faster and the next step is ready by the time it's tapped. Once loaded they render directly
// (no lazy wrapper), so the step change never shows an empty frame.
// Steps change with a plain state change and a CSS fade (.enter). They used to run inside a browser
// view transition, which ignores every tap until it ends (0.3-0.6 s, longer on a busy phone).
let steps = null;
const loadSteps = () => (steps ||= Promise.all([import('./EventForm'), import('./RiderImport')])
  .then(([f, r]) => ({ EventForm: f.default, RiderImport: r.default }))
  .catch((x) => { steps = null; throw x; }));
const Wait = () => <div className="sk" style={{ height: 360 }} aria-busy="true" aria-label="טוען" />;
const Failed = () => (
  <div className="glass card" role="alert">
    <p>המסך לא נטען. בדוק חיבור ונסה שוב.</p>
    <button type="button" className="btn" onClick={() => window.location.reload()}>טען מחדש</button>
  </div>
);

// Step 1: pick one of your own templates (or start blank). Step 2: the normal form, filled in.
export default function NewEventFlow({ inventory, members, presets, isAdmin, myEmail }) {
  // undefined = still choosing (saved spec, client rider or blank), null = blank.
  const [picked, setPicked] = useState(undefined);
  const [mods, setMods] = useState(null);
  useEffect(() => {
    let alive = true;
    const get = () => loadSteps().then((m) => { if (alive) setMods(m); }).catch(() => {});
    const idle = window.requestIdleCallback || ((f) => setTimeout(f, 300));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const h = idle(get, { timeout: 1500 });
    return () => { alive = false; cancel(h); };
  }, []);
  // The step's code couldn't be loaded (no connection, or a new version went up).
  const [failed, setFailed] = useState(false);
  const EventForm = mods?.EventForm || (failed ? Failed : Wait);
  const RiderImport = mods?.RiderImport || (failed ? Failed : Wait);
  const byModel = useMemo(() => new Map(inventory.map((i) => [`${i.category}|${i.name}`, i])), [inventory]);

  const initial = useMemo(() => {
    if (!picked) return null;
    const equipment = [];
    const missing = [];
    for (const x of picked.items) {
      const row = byModel.get(`${x.category}|${x.name}`);
      if (row) equipment.push({ equipment_id: row.id, quantity: x.quantity }); else missing.push(x);
    }
    return {
      equipment, missing, crew: [], finance: null, notes: picked.notes || '',
      setup_time: picked.setup_time || '', start_time: picked.start_time || '', end_time: picked.end_time || '',
    };
  }, [picked, byModel]);

  const choose = (p) => { setPicked(p); window.scrollTo({ top: 0 }); };
  // Building from the client's rider: its own screen, then the form like any saved spec.
  const [rider, setRider] = useState(false);
  // Tapped before the idle load finished: fetch now.
  useEffect(() => { if (!mods && (picked !== undefined || rider)) loadSteps().then(setMods).catch(() => setFailed(true)); }, [mods, picked, rider]);
  if (rider && picked === undefined) {
    return <RiderImport inventory={inventory} onBack={() => setRider(false)} onDone={(p) => { setRider(false); choose(p); }} />;
  }

  if (picked !== undefined) {
    return (
      <div key="form" className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <button type="button" className="from-preset" onClick={() => setPicked(undefined)}>
          <span><b>{picked ? `ממפרט: ${picked.name}` : 'אירוע ריק'}</b><span className="small muted">{picked ? 'הציוד, השעות וההערות כבר מולאו. אפשר לשנות הכל.' : 'ממלאים הכל ידנית.'}</span></span>
          <span className="swap">החלף</span>
        </button>
        {initial?.missing?.length > 0 && (
          <p className="small warn">לא במחסן: {initial.missing.map((m) => `${m.name} ×${m.quantity}`).join(', ')}. אפשר להשלים מספק השכרה.</p>
        )}
        <EventForm key={picked?.id || 'blank'} initial={initial} members={members} inventory={inventory} presets={presets} isAdmin={isAdmin} myEmail={myEmail} />
      </div>
    );
  }

  return (
    <div key="pick" className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <button type="button" className="rider-entry" onClick={() => { setRider(true); window.scrollTo({ top: 0 }); }}>
        <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
        <span><b>הוספה לפי מפרט לקוח</b><span className="small muted">PDF, צילום או טקסט. נבדק מול המחסן, עם חלופות למה שאין.</span></span>
      </button>

      {presets.length > 0 ? (
        <>
          <p className="muted">מתחילים ממפרט שמור, והבמה, השעות וההערות מוכנים. או יוצרים מפרט חדש.</p>
          <div className="preset-grid">
            {presets.map((p) => <PresetCard key={p.id} p={p} onClick={() => choose(p)} />)}
          </div>
        </>
      ) : (
        <div className="empty-presets">
          <b>עוד אין מפרטים</b>
          <p className="muted">בונים במה לאירוע, ובסוף אפשר לשמור אותה כמפרט, למשל "חתונה 300 איש". מאז כל אירוע כזה נפתח מוכן.</p>
        </div>
      )}
      <button type="button" className="btn accent full" onClick={() => choose(null)}>צור מפרט חדש</button>
      <Link href="/events?past=1" className="small" style={{ alignSelf: 'center', padding: 10 }}>או שכפל מפרט קיים</Link>
    </div>
  );
}
