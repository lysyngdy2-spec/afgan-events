'use client';
import { useEffect, useRef, useState } from 'react';
import Stack, { useOpen } from '@/components/Stack';
import { saveHours, deleteHours } from '@/app/actions';
import { useBusy } from '@/lib/useBusy';
import { clock, dayMonth, hoursNumber, hoursText, minutesBetween, monthLabel, sumMinutes } from '@/lib/hours';
import { dayName } from '@/lib/format';
import './hours.css';

const total = (rows) => hoursNumber(sumMinutes(rows)).toLocaleString('he-IL');

// The month's sum on top, then what still needs hours, then a pile per month.
export default function MyHours({ rows, now }) {
  const [open, setOpen] = useState(null);
  const missing = rows.filter((r) => !r.start).reverse();
  const months = [];
  for (const r of rows.filter((x) => x.start).reverse()) {
    const key = r.date.slice(0, 7);
    if (months.at(-1)?.key === key) months.at(-1).list.push(r); else months.push({ key, list: [r] });
  }
  const state = useOpen('hours', missing.length ? 'missing' : months[0]?.key);
  const row = (r) => (
    <button key={r.id} type="button" className="r" onClick={() => setOpen(r)}>
      <span className="r-day"><b>{Number(r.date.slice(8))}</b><span>{dayName(r.date).replace('יום ', '')}</span></span>
      <span className="r-t"><b>{r.title}</b><span>{r.start ? <bdi dir="ltr">{clock(r.start)}-{clock(r.end)}</bdi> : dayMonth(r.date)}</span></span>
      {r.start ? <bdi className="r-sum">{hoursNumber(minutesBetween(r.start, r.end))}</bdi> : <span className="r-tag y">רישום שעות</span>}
    </button>
  );

  return (
    <>
      <section className="next">
        <div><p className="next-when"><bdi>{total(rows.filter((r) => r.date.startsWith(now)))}</bdi></p><p className="muted">שעות ב{monthLabel(now)}</p></div>
      </section>
      {rows.length === 0 && <p className="muted">עוד אין אירועים שעבדת בהם. אירוע מופיע כאן ביום שהוא מתקיים.</p>}
      <div className="piles">
        {missing.length > 0 && <Stack id="missing" state={state} title="חסרות שעות" count={missing.length} tone="yellow" sub={`${missing[0].title}, ${dayMonth(missing[0].date)}`}>{missing.map(row)}</Stack>}
        {months.map((m) => <Stack key={m.key} id={m.key} state={state} title={monthLabel(m.key)} count={total(m.list)} sub={m.list.length === 1 ? 'אירוע אחד' : `${m.list.length} אירועים`}>{m.list.map(row)}</Stack>)}
      </div>
      {open && <HoursDrawer key={open.id} row={open} onClose={() => setOpen(null)} />}
    </>
  );
}

// Bottom drawer: from, to, live total, save. Opens on the event's planned hours, so a normal day is one tap.
function HoursDrawer({ row, onClose }) {
  const box = useRef(null);
  const title = useRef(null);
  const [start, setStart] = useState(row.start || row.planStart);
  const [end, setEnd] = useState(row.end || row.planEnd);
  const [error, setError] = useState('');
  const [pending, go] = useBusy();
  useEffect(() => {
    box.current.showModal();
    title.current.focus(); // not the first time field: on a phone that would open the time wheel at once
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = was; };
  }, []);

  const ok = start && end && start !== end;
  const run = (action) => go(async () => {
    setError('');
    const r = await action();
    if (r?.error) setError(r.error); else onClose();
  }, () => setError('אין חיבור כרגע. נסה שוב.'));

  return (
    <dialog ref={box} className="hr-dialog" aria-labelledby="hr-title" onClose={onClose} onClick={(e) => { if (e.target === box.current) onClose(); }}>
      <form className="drawer hr-drawer" onSubmit={(e) => { e.preventDefault(); if (ok) run(() => saveHours(row.id, start, end)); }}>
        <div className="drawer-grip" aria-hidden="true" />
        <div>
          <h2 id="hr-title" ref={title} tabIndex={-1} className="hr-title">{row.title}</h2>
          <p className="muted">{dayMonth(row.date)}</p>
        </div>
        <div className="hr-times">
          <label>משעה<input type="time" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
          <label>עד שעה<input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} /></label>
        </div>
        <p className="hr-live" aria-live="polite">{ok ? <>סה״כ: <b>{hoursText(minutesBetween(start, end))}</b>{end < start ? ' (עד למחרת בבוקר)' : ''}</> : 'בחר שעת התחלה ושעת סיום'}</p>
        {!row.start && <p className="small muted">מילאנו לפי שעות האירוע. שנה אם עבדת בשעות אחרות.</p>}
        {error && <p className="small warn" role="alert">{error}</p>}
        <button className="btn accent full" disabled={!ok || pending}>{pending ? 'שומר…' : 'שמור שעות'}</button>
        <div className="grid2">
          {row.start && <button type="button" className="btn ghost" disabled={pending} onClick={() => run(() => deleteHours(row.id))}>מחק רישום</button>}
          <button type="button" className="btn ghost" style={row.start ? undefined : { gridColumn: '1 / -1' }} onClick={onClose}>ביטול</button>
        </div>
      </form>
    </dialog>
  );
}
