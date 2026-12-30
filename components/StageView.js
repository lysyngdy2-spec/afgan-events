import { SUBS, sectionOf, whatIs } from '@/lib/gearCats';
import './stage-view.css';

// The stage, straight from the front, the way the crowd sees it. What was picked stands on it, with its
// name and how many. What wasn't is a dashed outline. With onPick each part opens its list in GearPicker;
// without it the stage is to look at, and shows only what's coming.
// Cables, power, amps and the like have no place in the drawing. In GearPicker they're in the lists
// right below; to look at, they're named under it.
const W = 360, H = 276, FLOOR = 232, DECK = 186;
// One per type of gear that can be seen on a stage. box = where to tap, at = the middle of its label.
const PARTS = [
  { id: 'light.fixtures', cat: 'light', name: 'פנסים', box: [66, 0, 228, 70], at: [180, 18] },
  { id: 'video.screens', cat: 'video', name: 'מסכים', box: [104, 74, 152, 62], at: [180, 106] },
  { id: 'sound.mics', cat: 'sound', name: 'מיקרופונים', box: [66, 138, 228, 78], at: [180, 202] },
  { id: 'sound.speakers', cat: 'sound', name: 'רמקולים', box: [272, 80, 88, 194], at: [312, 257], twin: [0, 80, 60, 194] },
  { id: 'sound.consoles', cat: 'sound', name: 'קונסולות', box: [116, 220, 128, 54], at: [180, 257] },
];

const speaker = ({ category, group, name = '' }) =>
  category === 'סאבים' || /\bsub|סאב/i.test(name) ? 'subs' : category === 'מוניטורים' || /monitor|מוניטור/i.test(name) ? 'wedges' : group === 'ליין אריי' ? 'arrays' : 'tops';
const spread = (n, from, to) => Array.from({ length: n }, (_, i) => from + ((to - from) * (i + 0.5)) / n);

// rows = [{ ...a warehouse row, qty }]
export default function StageView({ rows, onPick }) {
  const n = {}, kinds = { tops: 0, arrays: 0, subs: 0, wedges: 0, lamps: 0 };
  for (const r of rows) {
    const s = sectionOf(r);
    n[s] = (n[s] || 0) + r.qty;
    if (s === 'sound.speakers') kinds[speaker(r)] += r.qty;
    if (s === 'light.fixtures' && whatIs(r) !== 'אפקט') kinds.lamps += r.qty; // a fog machine isn't a light
  }
  const seen = PARTS.filter((p) => onPick || n[p.id]);
  const rest = {}; // by name: each category has its own "כבלים ואביזרים"
  if (!onPick) for (const id in n) if (!PARTS.some((p) => p.id === id)) rest[SUBS[id].name] = (rest[SUBS[id].name] || 0) + n[id];
  const pct = ([x, y, w, h]) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` });

  return (
    <>
    <div className="sv">
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <Art n={n} kinds={kinds} ghosts={!!onPick} />
      </svg>
      {seen.map((p) => {
        const label = <span className="sv-tag" style={{ left: `${(p.at[0] / W) * 100}%`, top: `${(p.at[1] / H) * 100}%` }}>{p.name}{n[p.id] ? <b>{n[p.id]}</b> : <i aria-hidden="true" />}</span>;
        const cls = `sv-part${n[p.id] ? ' on' : ''}`;
        if (!onPick) return <div key={p.id} className={cls}>{label}</div>;
        const go = () => onPick(p.cat, p.id);
        return (
          <div key={p.id} className={cls}>
            {/* The other side's speakers: the same list, so only a bigger target. */}
            {p.twin && <span className="sv-hit" style={pct(p.twin)} onClick={go} />}
            <button type="button" className="sv-hit" style={pct(p.box)} aria-label={n[p.id] ? `${p.name}, ${n[p.id]}` : `הוסף ${p.name}`} onClick={go} />
            {label}
          </div>
        );
      })}
    </div>
    {Object.keys(rest).length > 0 && <p className="sv-rest">ועוד: {Object.entries(rest).map((x) => x.join(' ')).join(', ')}</p>}
    </>
  );
}

function Art({ n, kinds, ghosts }) {
  const lamps = Math.min(kinds.lamps, 10), mics = Math.min(n['sound.mics'] || 0, 7);
  const screens = Math.min(n['video.screens'] || 0, 3), desks = Math.min(n['sound.consoles'] || 0, 3);
  const wedges = Math.min(kinds.wedges, 4);
  const g = (on) => (on ? 'gear' : 'ghost');
  const lampAt = spread(lamps || (ghosts && !n['light.fixtures'] ? 5 : 0), 74, 286);
  const w = screens > 1 ? (136 - 6 * (screens - 1)) / screens : 128;
  return (
    <>
      {/* The stage itself: always there. */}
      <path className="rig" d={`M66 ${DECK}V38M294 ${DECK}V38`} />
      <path className="rig" d="M60 34H300M60 44H300M60 34l10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10 10 10 10-10" />
      {lamps > 0 && lampAt.map((x) => <path key={x} className="beam" d={`M${x - 4} 62h8L${x + 24} ${DECK}h-48z`} />)}
      <path className="deck" d={`M54 ${DECK}h252v32H54z`} />
      <path className="edge" d={`M54 ${DECK}h252`} />

      {screens > 0
        ? spread(screens, 180 - (w * screens + 6 * (screens - 1)) / 2 - 3, 180 + (w * screens + 6 * (screens - 1)) / 2 + 3).map((x) => <rect key={x} className="screen" x={x - w / 2} y="76" width={w} height="60" rx="3" />)
        : ghosts && <rect className="ghost" x="116" y="76" width="128" height="60" rx="3" />}

      {lampAt.map((x) => <path key={x} className={g(lamps)} d={`M${x - 6} 48h12v9l-2 6h-8l-2-6z`} />)}

      {spread(mics || (ghosts ? 3 : 0), 78, 282).map((x) => (
        <g key={x} className={mics ? 'mic' : 'mic off'}>
          <path d={`M${x} ${DECK - 1}v-32M${x - 6} ${DECK - 1}h12`} />
          <rect x={x - 3.5} y={DECK - 45} width="7" height="12" rx="3.5" />
        </g>
      ))}
      {spread(wedges, 92, 268).map((x) => <path key={x} className="gear" d={`M${x - 12} ${DECK + 1}l4-13h16l4 13z`} />)}

      {[28, 332].map((x, side) => <Stack key={x} x={x} side={side} kinds={kinds} ghosts={ghosts} />)}

      {(desks || ghosts) && <path className={g(desks)} d="M138 240l5-14h74l5 14z" />}
      {desks > 0 && spread(desks * 5, 146, 214).map((x) => <path key={x} className="dot" d={`M${x} 230v7`} />)}
    </>
  );
}

// One side's speakers: subs on the floor, tops on them, or on a stand when there are none.
function Stack({ x, side, kinds, ghosts }) {
  const mine = (k, max) => Math.min(max, side ? Math.ceil(k / 2) : Math.floor(k / 2));
  const subs = mine(kinds.subs, 2), arrays = mine(kinds.arrays, 4), tops = mine(kinds.tops, arrays ? 1 : 2);
  let y = FLOOR;
  const out = [];
  for (let i = 0; i < subs; i++) { y -= 30; out.push(<g key={`s${i}`}><rect className="gear" x={x - 21} y={y} width="42" height="29" rx="3" /><circle className="dot" cx={x} cy={y + 14.5} r="10" /></g>); }
  if (arrays) {
    // Line array: hung high, a slim cabinet each.
    for (let i = 0; i < arrays; i++) out.push(<rect key={`a${i}`} className="gear" x={x - 16} y={66 + i * 13} width="32" height="12" rx="2" />);
    out.push(<path key="chain" className="rig" d={`M${x} 48v18`} />);
  }
  if (tops) {
    if (!subs) { out.unshift(<path key="pole" className="rig" d={`M${x} ${FLOOR}v-46M${x - 12} ${FLOOR}l12-16 12 16`} />); y -= 44; }
    for (let i = 0; i < tops; i++) { y -= 41; out.push(<g key={`t${i}`}><rect className="gear" x={x - 16} y={y} width="32" height="40" rx="3" /><circle className="dot" cx={x} cy={y + 26} r="9.5" /><circle className="dot" cx={x} cy={y + 9} r="4" /></g>); }
  }
  const any = kinds.subs + kinds.tops + kinds.arrays > 0;
  if (!any && ghosts && !kinds.wedges) out.push(<g key="g"><rect className="ghost" x={x - 16} y="160" width="32" height="42" rx="3" /><rect className="ghost" x={x - 21} y="203" width="42" height="29" rx="3" /></g>);
  return out;
}
