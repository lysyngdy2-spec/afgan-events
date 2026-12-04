'use client';
import { useEffect, useRef, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase-browser';
import { CATS, SUBS, sectionOf } from '@/lib/gearCats';

const ORDER = Object.fromEntries(CATS.flatMap((c) => c.subs).map((s, i) => [s.id, i]));

// Event gear as a loading checklist: tap a line when it is in the vehicle.
// Green = loaded, red = still in the warehouse. Shared with the whole crew.
export default function LoadChecklist({ eventId, items, canTick }) {
  const [state, setState] = useState(() => Object.fromEntries(items.map((x) => [x.id, { at: x.loaded_at, by: x.loader }])));
  const [err, setErr] = useState('');
  // Taps still saving: a poll that lands meanwhile must not undo them on screen.
  const busy = useRef(0);

  // Pick up what the rest of the crew ticked: on return to the app and every 20 s while open.
  useEffect(() => {
    const sb = supabaseBrowser();
    const pull = async () => {
      if (document.visibilityState !== 'visible') return;
      const { data } = await sb.from('event_equipment').select('equipment_id, loaded_at, profiles(name)').eq('event_id', eventId);
      if (data && !busy.current) setState(Object.fromEntries(data.map((r) => [r.equipment_id, { at: r.loaded_at, by: r.profiles?.name || null }])));
    };
    const t = setInterval(pull, 20000);
    document.addEventListener('visibilitychange', pull);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', pull); };
  }, [eventId]);

  const toggle = async (id) => {
    if (!canTick) return;
    const prev = state[id];
    const on = !prev?.at;
    setErr('');
    setState((s) => ({ ...s, [id]: on ? { at: new Date().toISOString(), by: 'אתה' } : { at: null, by: null } }));
    if (navigator.vibrate) navigator.vibrate(on ? 12 : 6);
    busy.current += 1;
    const { error } = await supabaseBrowser().rpc('set_loaded', { eid: eventId, eqid: id, is_loaded: on });
    busy.current -= 1;
    if (error) { setState((s) => ({ ...s, [id]: prev })); setErr('לא נשמר, בדוק חיבור ונסה שוב'); }
  };

  const done = items.filter((x) => state[x.id]?.at).length;
  const all = done === items.length;
  // Same grouping as the gear list: category · sub-category.
  const byCat = {};
  for (const x of [...items].sort((a, b) => ORDER[sectionOf(a)] - ORDER[sectionOf(b)])) {
    const sec = sectionOf(x);
    (byCat[`${CATS.find((c) => c.id === SUBS[sec].cat).name} · ${SUBS[sec].name}`] ||= []).push(x);
  }

  return (
    <section className="glass card load">
      <div className="row">
        <h2 style={{ fontSize: 16 }}>מפרט ציוד · העמסה</h2>
        <span className={`load-count ${all ? 'ok' : ''}`}>{all ? '✓ הכל ברכב' : <>ברכב <bdi>{done}/{items.length}</bdi></>}</span>
      </div>
      <div className="load-bar" aria-hidden><i style={{ width: `${(done / items.length) * 100}%` }} /></div>
      {canTick && !all && <p className="small muted">לוחצים על פריט כשהוא עולה לרכב. כל הצוות רואה.</p>}
      {err && <p className="warn small" role="alert">{err}</p>}
      {Object.entries(byCat).map(([cat, list]) => (
        <div key={cat}>
          <p className="small muted" style={{ fontWeight: 500, marginTop: 6 }}>{cat}</p>
          {list.map((x) => {
            const s = state[x.id] || {};
            const on = !!s.at;
            return (
              <button key={x.id} type="button" className={`load-row ${on ? 'on' : 'off'}`} onClick={() => toggle(x.id)}
                disabled={!canTick} aria-pressed={on} aria-label={`${x.name}, ${on ? 'ברכב' : 'עוד לא הועמס'}`}>
                <span className="load-dot" aria-hidden>{on ? '✓' : ''}</span>
                <span className="load-name">
                  <bdi>{x.name}</bdi>
                  <span className="small">{on ? `ברכב${s.by ? ` · ${s.by}` : ''}` : 'עוד לא הועמס'}</span>
                </span>
                <span className="qty">{x.quantity}</span>
              </button>
            );
          })}
        </div>
      ))}
    </section>
  );
}
