'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import MonthBar from '@/components/MonthBar';
import { saveHours, deleteHours } from '@/app/actions';
import { clock, dayMonth, hoursNumber, hoursText, minutesBetween, sumMinutes } from '@/lib/hours';
import './hours.css';

export default function MyHours({ rows, now }) {
  const [month, setMonth] = useState(now);
  const [open, setOpen] = useState(null);
  const list = rows.filter((r) => r.date.startsWith(month));
  const first = rows[0]?.date.slice(0, 7);

  return (
    <>
      <MonthBar month={month} min={first && first < now ? first : now} max={now} onChange={setMonth} />
      {list.length === 0 ? (
        <p className="glass hr-none muted">אין אירועים שעבדת בהם בחודש הזה. אירוע מופיע כאן ביום שהוא מתקיים.</p>
      ) : (
        <>
          <ul className="glass hr-card">
            {list.map((r) => (
              <li key={r.id}>
                <button type="button" className="hr-row" onClick={() => setOpen(r)}>
                  <span className="hr-name"><b>{r.title}</b><bdi>{dayMonth(r.date)}</bdi></span>
                  {r.start ? (
                    <span className="hr-line"><bdi dir="ltr">{clock(r.start)}-{clock(r.end)}</bdi><i aria-hidden="true" /><span>סה״כ: {hoursText(minutesBetween(r.start, r.end))}</span></span>
                  ) : <span className="hr-add">רישום שעות</span>}
                </button>
              </li>
            ))}
          </ul>
          <p className="glass-amber hr-total"><span>סה״כ שעות החודש</span><b><bdi>{hoursNumber(sumMinutes(list)).toLocaleString('he-IL')}</bdi></b></p>
        </>
      )}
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
  const [pending, go] = useTransition();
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
    const r = await action().catch(() => ({ error: 'אין חיבור כרגע. נסה שוב.' }));
    if (r?.error) setError(r.error); else onClose();
  });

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
