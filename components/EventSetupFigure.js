'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildScene, proj, pathOf } from './iso/scene';
import { LAYERS, LAYER_OF_KIND, kindOf, sceneFrom } from '@/lib/setMap';
import { SUBS, sectionOf } from '@/lib/gearCats';

const LAYER_IX = Object.fromEntries(LAYERS.map((l, i) => [l.id, i]));
const K = 0.45; // exploded view scales down to make room for the gaps

// The event's gear as the crew sees it: an isometric stage with exactly what's coming, and
// "פרק לשכבות" lifts it apart by category. To look at only; gear is picked in GearPicker.
export default function EventSetupFigure({ items }) {
  return items.length ? <Stage items={items} title="מה מביאים" /> : null;
}

function Stage({ items, title }) {
  const [exploded, setExploded] = useState(false);
  const chosen = useMemo(() => items.map((i) => ({ ...i, qty: i.quantity, kind: kindOf(i), cat: SUBS[sectionOf(i)].cat })), [items]);
  const units = chosen.reduce((t, r) => t + r.qty, 0);
  const catUnits = (id) => chosen.filter((r) => r.cat === id).reduce((t, r) => t + r.qty, 0);
  const { counts, scene } = useMemo(() => sceneFrom(chosen), [chosen]);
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

  return (
    <section className="set">
      <div className="set-head">
        <div><h2 className="set-title">{title}</h2><p className="small muted">{units} יחידות · {chosen.length} דגמים</p></div>
        <button type="button" className={`chip ${exploded ? 'on' : ''}`} aria-pressed={exploded} onClick={() => setExploded((e) => !e)}>
          {exploded ? 'הרכב חזרה' : 'פרק לשכבות'}
        </button>
      </div>

      <div className={`iso-card set-stage${exploded ? ' exploded' : ''}`} style={{ '--g': `${G}px`, '--k': K }}>
        <svg viewBox={built.viewBox} role="img" aria-label={`${title}: ${units} יחידות ציוד`} preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="cylg" x1="0" x2="1"><stop offset="0" stopColor="var(--iso-cyl-a)" /><stop offset=".55" stopColor="var(--iso-cyl-b)" /><stop offset="1" stopColor="var(--iso-cyl-c)" /></linearGradient>
            <linearGradient id="beamg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#FFF3A0" stopOpacity=".55" /><stop offset="1" stopColor="#FEE844" stopOpacity="0" /></linearGradient>
          </defs>
          <g className="world" style={{ transformOrigin: `${bx + bw / 2}px ${by + bh}px` }}>
            {layers.map((parts, li) => (
              <g key={LAYERS[li].id} className="layer" style={{ '--li': li }} data-layer={LAYERS[li].id}>
                {parts.map((g) => <g key={g.key} data-k={g.k} className={g.k === 'venue' ? undefined : 'drop'} dangerouslySetInnerHTML={{ __html: g.html }} />)}
              </g>
            ))}
            {!exploded && <Beams lights={built.lights} floor={built.floor} />}
          </g>
        </svg>

        {tags.map(({ l, li, top }) => (
          <span key={l.id} className="layer-tag" style={{ top: `${top}%`, animationDelay: `${(LAYERS.length - li) * 50}ms` }}>
            <b>{l.name}</b><span>{catUnits(l.zone)}</span>
          </span>
        ))}
      </div>
    </section>
  );
}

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
