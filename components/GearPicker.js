'use client';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { CATS, sectionOf, whatIs, WHAT_ORDER } from '@/lib/gearCats';
import { useFold } from '@/lib/useFold';
import StageView from './StageView';
import './gear-picker.css';

const AddGear = dynamic(() => import('./AddGear'), { ssr: false });
const MAX = 999;

const lacking = (r, qty, booked) => Math.max(0, qty + booked - r.quantity);
const missing = (n) => (n === 1 ? 'חסר 1' : `חסרים ${n}`);

// Gear from the warehouse: open sound, light or video, open a type, tap plus.
// A closed row says what was picked inside it, so closed = summary and open = picking.
// The stage on top shows it all at a glance, and a tap on a part of it opens that part's list.
// onAdded(row) = gear was added to the warehouse here; it may return how many to pick, otherwise one.
// extra = { id, title, summary, body }: one more fold under the three (notes of a saved spec).
function GearPicker({ inventory, qty, setQty, bookedBy = {}, onAdded, extra }) {
  const root = useRef(null);
  const [open, toggle, go] = useFold(root);
  const [adding, setAdding] = useState(null); // the type a new item goes into

  // Sorted once per warehouse, not per tap, so rows never move under the finger.
  const bySub = useMemo(() => {
    const m = {};
    for (const r of inventory) (m[sectionOf(r)] ||= []).push({ ...r, what: whatIs(r) });
    const at = (r) => (WHAT_ORDER.indexOf(r.what) + 1 || 99);
    for (const k in m) m[k].sort((a, b) => at(a) - at(b) || a.name.localeCompare(b.name, 'he', { numeric: true }));
    return m;
  }, [inventory]);

  const qtyRef = useRef(qty);
  qtyRef.current = qty;
  const bump = useCallback((id, d) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(MAX, (q[id] || 0) + d)) })), [setQty]);
  const put = useCallback((id, n) => setQty((q) => ({ ...q, [id]: n })), [setQty]);

  // Holding + or - runs through big numbers. The click that ends a hold doesn't count.
  const held = useRef(false);
  const timer = useRef(0);
  const stop = useCallback(() => clearTimeout(timer.current), []);
  useEffect(() => stop, [stop]);
  const press = useCallback((id, d) => {
    stop();
    held.current = false;
    const run = () => {
      held.current = true;
      bump(id, d);
      if (d > 0 || (qtyRef.current[id] || 0) > 1) timer.current = setTimeout(run, 110);
    };
    timer.current = setTimeout(run, 420);
  }, [bump, stop]);
  const tap = useCallback((id, d) => {
    stop();
    if (held.current) { held.current = false; return; }
    bump(id, d);
  }, [bump, stop]);

  const units = (rows) => rows.reduce((t, r) => t + (qty[r.id] || 0), 0);
  const summary = (rows, max) => {
    const on = rows.filter((r) => qty[r.id] > 0);
    if (!on.length) return null;
    const rest = on.length - max;
    const short = on.reduce((t, r) => t + lacking(r, qty[r.id], bookedBy[r.id] || 0), 0);
    const shown = rest > 0 ? on.slice(0, max) : on;
    return (
      <>
        {shown.map((r, i) => <span key={r.id}><span className="one"><bdi>{r.name}</bdi>{qty[r.id] > 1 ? ` ×${qty[r.id]}` : ''}</span>{i < shown.length - 1 ? ', ' : ''}</span>)}
        {rest > 0 && <span className="one"> ועוד {rest}</span>}
        {short > 0 && <span className="miss"> {missing(short)}</span>}
      </>
    );
  };

  return (
    <div className="gp" ref={root} onPointerUp={stop} onPointerCancel={stop} onPointerLeave={stop}>
      <section className="gp-stage">
        <h2>הבמה</h2>
        <p>נוגעים בחלק של הבמה, והרשימה שלו נפתחת.</p>
        <StageView rows={inventory.filter((r) => qty[r.id] > 0).map((r) => ({ ...r, qty: qty[r.id] }))} onPick={go} />
      </section>
      {CATS.map((c) => {
        const rows = c.subs.flatMap((s) => bySub[s.id] || []);
        return (
          <section key={c.id} className="gp-cat" data-fold={c.id}>
            <h2><Head id={c.id} title={c.name} count={units(rows)} open={open.cat === c.id} onClick={() => toggle(c.id)}>{summary(rows, 3) || 'עוד לא נבחר'}</Head></h2>
            <div className="gp-panel" data-panel={c.id} id={`gp-${c.id}`} hidden>
              <div className="gp-subs">
                {c.subs.map((s) => {
                  const list = bySub[s.id] || [];
                  return (
                    <section key={s.id} className={`gp-sub${list.length ? '' : ' none'}`} data-fold={s.id}>
                      <h3><Head id={s.id} title={s.name} count={units(list)} open={open.sub === s.id} onClick={() => toggle(s.id, true)}>{summary(list, 99)}</Head></h3>
                      <div className="gp-panel" data-panel={s.id} id={`gp-${s.id}`} hidden>
                        <ul className="gp-items">
                          {list.map((r) => <Item key={r.id} r={r} qty={qty[r.id] || 0} booked={bookedBy[r.id] || 0} press={press} tap={tap} put={put} />)}
                          {!list.length && <li className="gp-empty">עוד אין במחסן.</li>}
                          <li><button type="button" className="gp-more" onClick={() => setAdding(s)}>הוסף ציוד שלא ברשימה</button></li>
                        </ul>
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          </section>
        );
      })}
      {extra && (
        <section className="gp-cat" data-fold={extra.id}>
          <h2><Head id={extra.id} title={extra.title} open={open.cat === extra.id} onClick={() => toggle(extra.id)}>{extra.summary}</Head></h2>
          <div className="gp-panel" data-panel={extra.id} id={`gp-${extra.id}`} hidden><div className="gp-fields">{extra.body}</div></div>
        </section>
      )}
      {adding && createPortal(<AddGear manual into={adding} onClose={() => setAdding(null)} onAdded={(row) => { setAdding(null); bump(row.id, onAdded?.(row) || 1); }} />, document.body)}
    </div>
  );
}

function Head({ id, title, count, open, onClick, children }) {
  return (
    <button type="button" className="gp-head" aria-expanded={open} aria-controls={`gp-${id}`} onClick={onClick}>
      <span className="gp-t">{title}</span>
      <span className="gp-n">{count || ''}</span>
      {children && <span className="gp-s">{children}</span>}
      <span className="gp-v" aria-hidden="true" />
    </button>
  );
}

// One line of gear. Memoised, so a tap redraws only its own line and not the whole warehouse.
const Item = memo(function Item({ r, qty, booked, press, tap, put }) {
  const short = qty ? lacking(r, qty, booked) : 0;
  const stock = short ? missing(short) : `יש ${r.quantity}`;
  return (
    <li className={`gp-item${qty ? ' on' : ''}${short ? ' over' : ''}`}>
      {r.photo_url && <img src={r.photo_url} alt="" width="44" height="44" loading="lazy" />}
      {/* The name adds the first one, for a bigger target. The plus is the same action for a keyboard. */}
      <button type="button" className="gp-pick" tabIndex={-1} disabled={qty > 0} onClick={() => put(r.id, 1)}>
        <b><bdi>{r.name}</bdi></b>
        <span className="gp-m">{r.what ? `${r.what}, ` : ''}{stock}{booked > 0 ? `, ${booked} באירוע אחר` : ''}</span>
      </button>
      <span className="gp-step" onContextMenu={(e) => e.preventDefault()}>
        <button type="button" className="gp-pm plus" aria-label={`הוסף ${r.name}`} onPointerDown={() => press(r.id, 1)} onClick={() => tap(r.id, 1)} />
        {qty > 0 && (
          <>
            <select aria-label={`כמות ${r.name}`} value={qty} onChange={(e) => put(r.id, +e.target.value)}>
              {Array.from({ length: Math.max(Math.min(r.quantity, 200), 10, qty) + 1 }, (_, n) => <option key={n}>{n}</option>)}
            </select>
            <button type="button" className="gp-pm minus" aria-label={`הורד ${r.name}`} onPointerDown={() => press(r.id, -1)} onClick={() => tap(r.id, -1)} />
          </>
        )}
      </span>
    </li>
  );
});

// Typing in the form around it (name, times, notes) doesn't redraw the list.
export default memo(GearPicker);
