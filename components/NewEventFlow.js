'use client';
import { useMemo, useState } from 'react';
import { go } from '@/lib/vt';
import Link from 'next/link';
import EventForm from './EventForm';
import PresetCard from './PresetCard';
import RiderImport from './RiderImport';

// Step 1: pick one of your own templates (or start blank). Step 2: the normal form, filled in.
export default function NewEventFlow({ inventory, members, presets, isAdmin, myEmail }) {
  // undefined = still choosing (saved spec, client rider or blank), null = blank.
  const [picked, setPicked] = useState(undefined);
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

  const choose = (p) => go(() => { setPicked(p); window.scrollTo({ top: 0 }); });
  // Building from the client's rider: its own screen, then the form like any saved spec.
  const [rider, setRider] = useState(false);
  if (rider && picked === undefined) {
    return <RiderImport inventory={inventory} onBack={() => go(() => setRider(false))} onDone={(p) => { setRider(false); choose(p); }} />;
  }

  if (picked !== undefined) {
    return (
      <div className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <button type="button" className="from-preset" onClick={() => go(() => setPicked(undefined))}>
          <span><b>{picked ? `מסט: ${picked.name}` : 'אירוע ריק'}</b><span className="small muted">{picked ? 'הציוד, השעות וההערות כבר מולאו. אפשר לשנות הכל.' : 'ממלאים הכל ידנית.'}</span></span>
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
    <div className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <button type="button" className="rider-entry" onClick={() => go(() => { setRider(true); window.scrollTo({ top: 0 }); })}>
        <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
        <span><b>הוספה לפי מפרט לקוח</b><span className="small muted">PDF, צילום או טקסט. נבדק מול המחסן, עם חלופות למה שאין.</span></span>
      </button>

      {presets.length > 0 ? (
        <>
          <p className="muted">מתחילים מסט שמור, והבמה, השעות וההערות מוכנים. או בונים במה חדשה.</p>
          <div className="preset-grid">
            {presets.map((p) => <PresetCard key={p.id} p={p} onClick={() => choose(p)} />)}
          </div>
        </>
      ) : (
        <div className="empty-presets">
          <b>עוד אין סטים שמורים</b>
          <p className="muted">בונים במה לאירוע, ובסוף אפשר לשמור אותה כסט, למשל "חתונה 300 איש". מאז כל אירוע כזה נפתח מוכן.</p>
        </div>
      )}
      <button type="button" className="btn accent full" onClick={() => choose(null)}>בנה במה חדשה</button>
      <Link href="/events?past=1" className="small" style={{ alignSelf: 'center', padding: 10 }}>או שכפל אירוע שכבר היה</Link>
    </div>
  );
}
