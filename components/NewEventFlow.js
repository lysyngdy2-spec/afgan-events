'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import PresetCard from './PresetCard';
import { SPEC_ACCEPT } from '@/lib/eventSpec';

// The first screen is just a list of saved specs. The form and the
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

// What the form says at its top for each way in.
const STARTS = {
  none: ['אירוע בלי מפרט', 'רק הפרטים. אפשר להוסיף מפרט גם אחרי השמירה.'],
  text: ['מפרט מטקסט', 'מדביקים או כותבים, וזה נשמר לאירוע כמו שהוא.'],
  file: ['מפרט מקובץ', 'הקובץ מצורף לאירוע, והצוות פותח אותו משם.'],
  gear: ['מפרט מהמחסן', 'פותחים הגברה, תאורה או וידאו ומוסיפים בפלוס.'],
};

// Step 1: details only, or which kind of spec. Step 2: the same form every time.
export default function NewEventFlow({ inventory, members, presets, isAdmin, myEmail }) {
  // undefined = still choosing, null = no saved spec (start says how the form opens).
  const [picked, setPicked] = useState(undefined);
  const [start, setStart] = useState('none');
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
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

  const choose = (p, how = 'gear', f = null) => { setPicked(p); setStart(how); setFile(f); window.scrollTo({ top: 0 }); };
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
          <span><b>{picked ? `ממפרט: ${picked.name}` : STARTS[start][0]}</b><span className="small muted">{picked ? 'הציוד, השעות וההערות כבר מולאו. אפשר לשנות הכל.' : STARTS[start][1]}</span></span>
          <span className="swap">החלף</span>
        </button>
        {initial?.missing?.length > 0 && (
          <p className="small warn">לא במחסן: {initial.missing.map((m) => `${m.name} ×${m.quantity}`).join(', ')}. אפשר להשלים מספק השכרה.</p>
        )}
        <EventForm key={picked?.id || start} start={start} specFile={file} initial={initial} members={members} inventory={inventory} presets={presets} isAdmin={isAdmin} myEmail={myEmail} />
      </div>
    );
  }

  return (
    <div key="pick" className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <button type="button" className="rider-entry" onClick={() => choose(null, 'none')}>
        <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>
        <span><b>אירוע בלי מפרט</b><span className="small muted">מיקום, שעות, איש קשר וצוות, ונשלח.</span></span>
      </button>

      <h2 style={{ fontSize: 16, marginTop: 8 }}>אירוע עם מפרט</h2>
      <div className="grid2">
        <button type="button" className="glass rider-pick" onClick={() => choose(null, 'text')}>
          <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M8 5H5v16h14V5h-3" /><path d="M8 3h8v4H8zM8.5 12h7M8.5 16h5" /></svg>
          <b>הדבקת טקסט</b><span className="small muted">מקלוד, וואטסאפ או מייל</span>
        </button>
        <button type="button" className="glass rider-pick" onClick={() => fileRef.current?.click()}>
          <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
          <b>PDF או תמונה</b><span className="small muted">מצורף לאירוע כמו שהוא</span>
        </button>
        <button type="button" className="glass rider-pick" onClick={() => choose(null, 'gear')}>
          <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5l8 4.5 8-4.5M12 12v9" /></svg>
          <b>ציוד מהמחסן</b><span className="small muted">בוחרים מהציוד שלנו</span>
        </button>
        <button type="button" className="glass rider-pick" onClick={() => { setRider(true); window.scrollTo({ top: 0 }); }}>
          <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21M7.8 10.7l2 2 3.6-3.9" /></svg>
          <b>בדיקת מפרט לקוח</b><span className="small muted">מה יש במחסן, וחלופות</span>
        </button>
      </div>
      {/* Opened right from the tap, so choosing the file is the only step before the form. */}
      <input ref={fileRef} type="file" accept={SPEC_ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) choose(null, 'file', f); }} />

      {presets.length > 0 && (
        <>
          <h2 style={{ fontSize: 16, marginTop: 8 }}>או ממפרט שמור</h2>
          <div className="spec-list">
            {presets.map((p) => <PresetCard key={p.id} p={p} rows={inventory} onClick={() => choose(p)} />)}
          </div>
        </>
      )}
      <Link href="/events?past=1" className="small" style={{ alignSelf: 'center', padding: 10 }}>או שכפל מפרט קיים</Link>
    </div>
  );
}
