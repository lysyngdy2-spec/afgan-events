'use client';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { withTimeout } from '@/lib/withTimeout';
import { CATS, SUBS, sectionOf } from '@/lib/gearCats';

const ORDER = Object.fromEntries(CATS.flatMap((c) => c.subs).map((s, i) => [s.id, i]));
const CAT_NAME = Object.fromEntries(CATS.map((c) => [c.id, c.name]));
const POLL_MS = 20000;

// The Supabase client is ~70 kB of script. The checklist only needs it after the first tap or
// poll, so it loads in the background instead of holding up the event page.
let sbPromise = null;
const sb = () => (sbPromise ||= import('@/lib/supabase-browser').then((m) => m.supabaseBrowser())
  .catch((x) => { sbPromise = null; throw x; })); // a failed load must be tried again on the next tap

// Israel's date today, as YYYY-MM-DD (same as event_date).
const todayIL = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });

const same = (a, b) => {
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (a[k]?.at !== b[k]?.at || a[k]?.by !== b[k]?.by) return false;
  return true;
};

// One line. Memoised, so a tap or a poll redraws only the lines that changed.
const Row = memo(function Row({ id, name, quantity, at, by, canTick, onToggle }) {
  const on = !!at;
  return (
    <button type="button" className={`load-row ${on ? 'on' : 'off'}`} onClick={() => onToggle(id)}
      disabled={!canTick} aria-pressed={on} aria-label={`${name}, ${on ? 'ברכב' : 'עוד לא הועמס'}`}>
      <span className="load-dot" aria-hidden>{on ? '✓' : ''}</span>
      <span className="load-name">
        <bdi>{name}</bdi>
        <span className="small">{on ? `ברכב${by ? ` · ${by}` : ''}` : 'עוד לא הועמס'}</span>
      </span>
      <span className="qty">{quantity}</span>
    </button>
  );
});

// Event gear as a loading checklist: tap a line when it is in the vehicle.
// Green = loaded, red = still in the warehouse. Shared with the whole crew.
export default function LoadChecklist({ eventId, items, canTick, eventDate }) {
  const [state, setState] = useState(() => Object.fromEntries(items.map((x) => [x.id, { at: x.loaded_at, by: x.loader }])));
  const [err, setErr] = useState('');
  // Taps still saving: a poll that lands meanwhile must not undo them on screen.
  const busy = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Pick up what the rest of the crew ticked: on return to the app and every 20 s while open.
  // Only while the screen is visible, and not at all for an event that is already over
  // (nobody loads a truck for last week; the page still shows the final state).
  const live = !eventDate || eventDate >= todayIL();
  useEffect(() => {
    if (!live) return;
    let t = null;
    let alive = true;
    const pull = async () => {
      const { data } = await withTimeout(sb().then((c) => c.from('event_equipment').select('equipment_id, loaded_at, profiles(name)').eq('event_id', eventId)), 12000)
        .catch(() => ({}));
      if (!alive || !data || busy.current) return;
      const next = Object.fromEntries(data.map((r) => [r.equipment_id, { at: r.loaded_at, by: r.profiles?.name || null }]));
      // Nothing changed: keep the same object, so nothing re-renders.
      if (!same(next, stateRef.current)) setState(next);
    };
    const start = () => { if (!t) t = setInterval(pull, POLL_MS); };
    const stop = () => { clearInterval(t); t = null; };
    const onVis = () => {
      if (document.visibilityState === 'visible') { pull(); start(); } else stop();
    };
    if (document.visibilityState === 'visible') start();
    document.addEventListener('visibilitychange', onVis);
    return () => { alive = false; stop(); document.removeEventListener('visibilitychange', onVis); };
  }, [eventId, live]);

  const toggle = useCallback(async (id) => {
    if (!canTick) return;
    const prev = stateRef.current[id];
    const on = !prev?.at;
    setErr('');
    setState((s) => ({ ...s, [id]: on ? { at: new Date().toISOString(), by: 'אתה' } : { at: null, by: null } }));
    if (navigator.vibrate) navigator.vibrate(on ? 12 : 6);
    busy.current += 1;
    let error = null;
    try { ({ error } = await withTimeout(sb().then((c) => c.rpc('set_loaded', { eid: eventId, eqid: id, is_loaded: on })), 12000)); } catch (x) { error = x; }
    busy.current -= 1;
    if (error) { setState((s) => ({ ...s, [id]: prev })); setErr('לא נשמר, בדוק חיבור ונסה שוב'); }
  }, [canTick, eventId]);

  // Same grouping as the gear list: category · sub-category. Depends only on the items.
  const groups = useMemo(() => {
    const byCat = {};
    for (const x of [...items].sort((a, b) => ORDER[sectionOf(a)] - ORDER[sectionOf(b)])) {
      const sec = sectionOf(x);
      (byCat[`${CAT_NAME[SUBS[sec].cat]} · ${SUBS[sec].name}`] ||= []).push(x);
    }
    return Object.entries(byCat);
  }, [items]);

  const done = items.reduce((n, x) => n + (state[x.id]?.at ? 1 : 0), 0);
  const all = done === items.length;

  return (
    <section className="glass card load">
      <div className="row">
        <h2 style={{ fontSize: 16 }}>מפרט ציוד · העמסה</h2>
        <span className={`load-count ${all ? 'ok' : ''}`}>{all ? '✓ הכל ברכב' : <>ברכב <bdi>{done}/{items.length}</bdi></>}</span>
      </div>
      <div className="load-bar" aria-hidden><i style={{ width: `${(done / items.length) * 100}%` }} /></div>
      {canTick && !all && <p className="small muted">לוחצים על פריט כשהוא עולה לרכב. כל הצוות רואה.</p>}
      {err && <p className="warn small" role="alert">{err}</p>}
      {groups.map(([cat, list]) => (
        <div key={cat} className="load-group">
          <p className="small muted" style={{ fontWeight: 500, marginTop: 6 }}>{cat}</p>
          {list.map((x) => {
            const s = state[x.id];
            return <Row key={x.id} id={x.id} name={x.name} quantity={x.quantity} at={s?.at || null} by={s?.by || null} canTick={canTick} onToggle={toggle} />;
          })}
        </div>
      ))}
    </section>
  );
}
