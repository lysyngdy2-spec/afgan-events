'use client';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { buildScene, proj, pathOf } from './iso/scene';
import { LAYERS, LAYER_OF_KIND, kindOf, sceneFrom } from '@/lib/setMap';
import { CATS, SUBS, sectionOf } from '@/lib/gearCats';
import dynamic from 'next/dynamic';
import GearObject from './GearObject';

const AddGear = dynamic(() => import('./AddGear'), { ssr: false });
const LAYER_IX = Object.fromEntries(LAYERS.map((l, i) => [l.id, i]));
const K = 0.45; // exploded view scales down to make room for the gaps
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c]));

// The event's set: an isometric stage that fills up as you add gear.
// Tap a glowing spot to add to that part of the stage; "פרק לשכבות" lifts the
// set apart into sound, light, screens and power, like an exploded drawing.
function SetBuilder({ inventory, qty, setQty, bookedBy = {}, canAdd, onAdded, title = 'המפרט של האירוע', readOnly = false }) {
  const [exploded, setExploded] = useState(false);
  const [zone, setZone] = useState(null);
  const [focus, setFocus] = useState(null); // kind to light up
  const [adding, setAdding] = useState(false);
  const [sub, setSub] = useState(null); // sub-category filter inside the open category (null = all)

  const rows = useMemo(() => inventory.map((i) => {
    const sec = sectionOf(i);
    return { ...i, qty: qty[i.id] || 0, kind: kindOf(i), sub: sec, cat: SUBS[sec].cat };
  }), [inventory, qty]);
  const chosen = rows.filter((r) => r.qty > 0);
  const units = chosen.reduce((t, r) => t + r.qty, 0);
  const { counts, scene } = useMemo(() => sceneFrom(chosen), [chosen.map((r) => r.id + ':' + r.qty).join()]); // eslint-disable-line
  const built = useMemo(() => buildScene({ scene, counts, fixed: true, compact: true }), [scene, counts]);
  const [bx, by, bw, bh] = built.box;
  const G = bh * 0.26;

  // Layer -> parts in painter's order; same-kind neighbours share one <g>.
  const layers = useMemo(() => {
    const ls = LAYERS.map(() => []);
    const occ = {};
    for (const p of built.parts) {
      const li = LAYER_IX[LAYER_OF_KIND[p.k] || 'base'];
      const g = ls[li], last = g[g.length - 1];
      if (last && last.k === p.k) last.html += p.d;
      else { occ[p.k] = (occ[p.k] || 0) + 1; g.push({ k: p.k, key: `${p.k}:${occ[p.k]}:${counts[p.k] || 0}`, html: p.d }); }
    }
    return ls;
  }, [built, counts]);

  // Screen position (in %) of a scene point, in either view.
  const at = ([x, y], li = 0) => {
    if (exploded) {
      const ox = bx + bw / 2, oy = by + bh;
      x = ox + K * (x - ox); y = oy + K * (y - li * G - oy);
    }
    return { left: `${((x - bx) / bw) * 100}%`, top: `${((y - by) / bh) * 100}%` };
  };

  // Exploded callouts: one column at the side, each at its layer's height, never overlapping.
  const tags = (() => {
    if (!exploded) return [];
    const t = LAYERS.map((l, li) => ({ l, li })).filter(({ l }) => l.zone).map(({ l, li }) => { const p = at(built.anchors[l.zone], li); return { l, li, top: parseFloat(p.top), ax: parseFloat(p.left), ay: parseFloat(p.top) }; }).sort((a, b) => a.top - b.top);
    for (let i = 1; i < t.length; i++) t[i].top = Math.max(t[i].top, t[i - 1].top + 11);
    const over = t[t.length - 1].top - 92;
    if (over > 0) t.forEach((x) => (x.top -= over));
    return t;
  })();

  const used = new Set(chosen.map((r) => r.cat));
  const catUnits = (id) => chosen.filter((r) => r.cat === id).reduce((t, r) => t + r.qty, 0);
  const subUnits = (id) => chosen.filter((r) => r.sub === id).reduce((t, r) => t + r.qty, 0);
  const bump = useCallback((id, d) => setQty((q) => ({ ...q, [id]: Math.max(0, Math.min(999, (q[id] || 0) + d)) })), [setQty]);

  const open = (z) => { setZone(z); setSub(null); setFocus(null); };
  const cat = zone ? CAT[zone] : null;
  const inCat = zone ? rows.filter((r) => r.cat === zone) : [];
  const groups = cat ? cat.subs.filter((s) => !sub || s.id === sub).map((s) => ({ ...s, rows: inCat.filter((r) => r.sub === s.id) })) : [];

  return (
    <section className="set">
      <div className="set-head">
        <div><h2 className="set-title">{title}</h2><p className="small muted">{units ? `${units} יחידות · ${chosen.length} דגמים` : readOnly ? 'עוד לא נבחר ציוד' : 'נגיעה בנקודה מוסיפה ציוד לאותו מקום'}</p></div>
        <button type="button" className={`chip ${exploded ? 'on' : ''}`} aria-pressed={exploded} onClick={() => { setExploded((e) => !e); setFocus(null); }}>
          {exploded ? 'הרכב חזרה' : 'פרק לשכבות'}
        </button>
      </div>

      <div className={`iso-card set-stage${exploded ? ' exploded' : ''}${focus ? ' has-hi' : ''}`} style={{ '--g': `${G}px`, '--k': K }}>
        <svg viewBox={built.viewBox} role="img" aria-label={`${title}: ${units} יחידות ציוד`} preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="cylg" x1="0" x2="1"><stop offset="0" stopColor="var(--iso-cyl-a)" /><stop offset=".55" stopColor="var(--iso-cyl-b)" /><stop offset="1" stopColor="var(--iso-cyl-c)" /></linearGradient>
            <linearGradient id="beamg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#FFF3A0" stopOpacity=".55" /><stop offset="1" stopColor="#FEE844" stopOpacity="0" /></linearGradient>
          </defs>
          <g className="world" style={{ transformOrigin: `${bx + bw / 2}px ${by + bh}px` }}>
            {layers.map((parts, li) => (
              <g key={LAYERS[li].id} className="layer" style={{ '--li': li }} data-layer={LAYERS[li].id}>
                {parts.map((g) => <g key={g.key} data-k={g.k} className={`${focus === g.k ? 'on' : ''}${g.k === 'venue' ? '' : ' drop'}`} dangerouslySetInnerHTML={{ __html: g.html }} />)}
              </g>
            ))}
            {!exploded && <Beams lights={built.lights} floor={built.floor} />}
          </g>
        </svg>

        {!exploded && !readOnly && CATS.map((c) => (
          <button key={c.id} type="button" className={`pin${used.has(c.id) ? ' used' : ''}`} style={at(built.anchors[c.id])} onClick={() => open(c.id)} aria-label={`הוסף: ${c.name}`}>
            <span className="pin-dot">{catUnits(c.id) || '+'}</span><span className="pin-label">{c.name}</span>
          </button>
        ))}
        {exploded && tags.map(({ l, li, top, ax, ay }) => (
          <button key={l.id} type="button" className="layer-tag" style={{ top: `${top}%`, animationDelay: `${(LAYERS.length - li) * 50}ms`, '--ax': `${ax}%`, '--ay': `${ay - top}%` }} onClick={() => (readOnly ? setFocus(null) : open(l.zone))}>
            <b>{l.name}</b><span>{catUnits(l.zone) || '+'}</span>
          </button>
        ))}
      </div>

      {!readOnly && chosen.length > 0 && (
        <div className="set-list">
          {chosen.map((r) => {
            const over = r.qty + (bookedBy[r.id] || 0) > r.quantity;
            return (
              <div key={r.id} className="list-row" onPointerEnter={() => setFocus(r.kind)} onPointerLeave={() => setFocus(null)} style={over ? { color: 'var(--red-text)' } : undefined}>
                <button type="button" className="set-item" onClick={() => setFocus(focus === r.kind ? null : r.kind)}>
                  <bdi>{r.name}</bdi><span className="small muted">{CAT[r.cat].name} · {SUBS[r.sub].name}{over ? ` · חסרים ${r.qty + (bookedBy[r.id] || 0) - r.quantity}` : ''}</span>
                </button>
                <span className="stepper">
                  <button type="button" aria-label="הוסף" onClick={() => bump(r.id, 1)}>+</button>
                  <b style={{ minWidth: 20, textAlign: 'center' }}>{r.qty}</b>
                  <button type="button" aria-label="הפחת" onClick={() => bump(r.id, -1)}>−</button>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {zone && createPortal(
        <div className="drawer-back" onClick={(e) => { if (e.target === e.currentTarget) setZone(null); }}>
          <div className="drawer" role="dialog" aria-modal="true" aria-label={cat.name}>
            <div className="drawer-grip" />
            <div className="row" style={{ gap: 10 }}>
              <div className="cat-tabs" role="tablist" aria-label="קטגוריה">
                {CATS.map((c) => (
                  <button key={c.id} type="button" role="tab" aria-selected={zone === c.id} className={zone === c.id ? 'on' : ''} onClick={() => open(c.id)}>
                    {c.name}{catUnits(c.id) > 0 && <i>{catUnits(c.id)}</i>}
                  </button>
                ))}
              </div>
              <button type="button" className="chip" onClick={() => setZone(null)}>סיום</button>
            </div>
            <div className="sub-chips" aria-label="תת קטגוריה">
              {cat.subs.map((s) => {
                const n = inCat.filter((r) => r.sub === s.id).length;
                return (
                  <button key={s.id} type="button" aria-pressed={sub === s.id} className={`chip${sub === s.id ? ' on' : ''}${n ? '' : ' empty'}`} onClick={() => setSub(sub === s.id ? null : s.id)}>
                    {s.name}{subUnits(s.id) > 0 && <i>{subUnits(s.id)}</i>}
                  </button>
                );
              })}
            </div>
            <div className="drawer-list" key={zone + (sub || '')}>
              {groups.filter((s) => s.rows.length || sub).map((s) => (
                <div key={s.id} className="sub-group">
                  {!sub && <p className="sub-head">{s.name}{s.hint && <span> · {s.hint}</span>}</p>}
                  {s.rows.length === 0 && <p className="muted small" style={{ padding: '14px 0' }}>עוד אין במחסן {s.name}{s.hint ? ` (${s.hint})` : ''}. מצלמים או מוסיפים ידנית פעם אחת, ומאז זה כאן.</p>}
                  {s.rows.map((r) => <DrawerRow key={r.id} r={r} qty={r.qty} booked={bookedBy[r.id] || 0} bump={bump} />)}
                </div>
              ))}
              {!sub && inCat.length === 0 && <p className="muted small" style={{ padding: '14px 0' }}>עוד אין במחסן ציוד {cat.name}. מצלמים או מוסיפים ידנית פעם אחת, ומאז הוא כאן.</p>}
            </div>
            {canAdd && (
              <div className="drawer-add">
                <button type="button" className="btn accent" onClick={() => setAdding('camera')}>צלם ציוד</button>
                <button type="button" className="btn ghost" onClick={() => setAdding('manual')}>הוסף ידנית</button>
              </div>
            )}
          </div>
        </div>, document.body)}
      {adding && createPortal(<AddGear manual={adding === 'manual'} cat={zone} sub={sub} onClose={() => setAdding(false)} onAdded={(row) => { setAdding(false); onAdded?.(row); bump(row.id, 1); }} />, document.body)}
    </section>
  );
}

// Re-renders and re-draws the gear model only when its own line changes,
// so a tap on one stepper doesn't redraw 90+ rows of the warehouse list.
const DrawerRow = memo(function DrawerRow({ r, qty, booked, bump }) {
  return (
    <div className="list-row">
      <span className="gear-name">
        <GearObject row={r} size={44} />
        <span><bdi>{r.name}</bdi><span className="small muted"> במחסן {r.quantity}{booked ? `, תפוס ${booked}` : ''}</span></span>
      </span>
      {qty ? (
        <span className="stepper"><button type="button" aria-label="הוסף" onClick={() => bump(r.id, 1)}>+</button><b style={{ minWidth: 20, textAlign: 'center' }}>{qty}</b><button type="button" aria-label="הפחת" onClick={() => bump(r.id, -1)}>−</button></span>
      ) : <button type="button" className="chip" onClick={() => bump(r.id, 1)}>הוסף</button>}
    </div>
  );
}, (a, b) => a.qty === b.qty && a.booked === b.booked && a.bump === b.bump && a.r.id === b.r.id && a.r.name === b.r.name
  && a.r.quantity === b.r.quantity && a.r.photo_url === b.r.photo_url && a.r.tone === b.r.tone && a.r.category === b.r.category && a.r.catalog_group === b.r.catalog_group);

// Typing in the form around the stage (name, times, notes) doesn't redraw the stage.
export default memo(SetBuilder);

// Moving-head beams sweeping the dance floor; drawn on refs, never by re-rendering.
function Beams({ lights, floor }) {
  const beams = useRef([]), spots = useRef([]), root = useRef(null);
  const ls = lights.slice(0, 8);
  useEffect(() => {
    if (!ls.length) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0, visible = true;
    const t0 = performance.now();
    const cx = (floor.x0 + floor.x1) / 2, cy = (floor.y0 + floor.y1) / 2;
    const ax = (floor.x1 - floor.x0) / 2 - 3, ay = (floor.y1 - floor.y0) / 2 - 2;
    let last = 0;
    const draw = (now) => {
      // The beams sweep slowly; 30 frames a second looks the same and halves the work.
      if (now - last < 32) { if (visible && !still) raf = requestAnimationFrame(draw); return; }
      last = now;
      const t = (now - t0) / 1000;
      ls.forEach((L, i) => {
        const ph = i * 1.7;
        const x = cx + ax * Math.sin(t * 0.35 + ph), y = cy + ay * Math.cos(t * 0.27 + ph * 0.8);
        const H = proj(L.x, L.y, L.z);
        const ring = Array.from({ length: 14 }, (_, j) => { const a = (j / 14) * Math.PI * 2; return proj(x + 2.4 * Math.cos(a), y + 2.4 * Math.sin(a), 0.1); });
        const C = proj(x, y, 0.1), vx = C[0] - H[0], vy = C[1] - H[1];
        let lo = ring[0], hi = ring[0], lc = Infinity, hc = -Infinity;
        for (const p of ring) { const cr = (p[0] - H[0]) * vy - (p[1] - H[1]) * vx; if (cr < lc) { lc = cr; lo = p; } if (cr > hc) { hc = cr; hi = p; } }
        beams.current[i]?.setAttribute('d', pathOf([H, lo, hi]));
        spots.current[i]?.setAttribute('d', pathOf(ring));
      });
      if (visible && !still) raf = requestAnimationFrame(draw);
    };
    draw(t0 + 4000);
    const el = root.current?.ownerSVGElement;
    const io = el && new IntersectionObserver(([e]) => { visible = e.isIntersecting; cancelAnimationFrame(raf); if (visible && !still) raf = requestAnimationFrame(draw); });
    io?.observe(el);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [ls.length, floor]); // eslint-disable-line
  return (
    <g className="beams" aria-hidden="true" ref={root}>
      {ls.map((L, i) => <g key={i}><path ref={(n) => (spots.current[i] = n)} className="spot" /><path ref={(n) => (beams.current[i] = n)} className="beam" /></g>)}
    </g>
  );
}
