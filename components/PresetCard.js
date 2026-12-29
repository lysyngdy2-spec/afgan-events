import Link from 'next/link';
import { hm } from '@/lib/format';
import { specTotals } from '@/lib/gearCats';
import './gear-picker.css';

// A saved spec as one row: its name and how much of each category. rows = the warehouse.
export default function PresetCard({ p, rows, href, onClick }) {
  const body = (
    <>
      <b>{p.name}</b>
      <span>{specTotals(p.items, rows)}{p.start_time ? <>, מתחיל ב־<bdi>{hm(p.start_time)}</bdi></> : null}</span>
    </>
  );
  return onClick ? <button type="button" className="spec-row" onClick={onClick}>{body}</button> : <Link href={href} className="spec-row">{body}</Link>;
}
