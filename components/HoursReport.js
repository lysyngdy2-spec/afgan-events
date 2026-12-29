'use client';
import { useEffect, useRef, useState } from 'react';
import MonthBar from '@/components/MonthBar';
import { clock, dayMonth, hoursNumber, minutesBetween, reportTitle, sumMinutes } from '@/lib/hours';
import { authorizeSheets, createSheet, saveCsv, sheetsToken } from '@/lib/gsheets';
import './hours.css';

const FileIco = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V4M8 8l4-4 4 4M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" /></svg>;

export default function HoursReport({ person, rows, now, initialMonth, email }) {
  const [month, setMonth] = useState(initialMonth);
  const [out, setOut] = useState({}); // { busy } | { url } | { error }
  const resumed = useRef(false);
  const list = rows.filter((r) => r.date.startsWith(month));
  const first = rows[0]?.date.slice(0, 7);
  const min = first && first < now ? first : now;

  const send = async (token) => {
    setOut({ busy: true });
    const r = await createSheet(token, reportTitle(person.name, month), list);
    setOut(r.url ? { url: r.url } : { error: r.off ? 'שירות גוגל שיטס עוד לא הופעל בחשבון של האפליקציה.' : 'גוגל שיטס לא יצר את הקובץ.' });
  };
  const onExport = () => {
    const token = sheetsToken();
    if (token) return send(token);
    setOut({ busy: true });
    authorizeSheets(email, `/hours/team/${person.id}?m=${month}`);
  };

  // Back from Google's permission screen: finish the export that was asked for.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('export');
    if (!q || resumed.current) return;
    resumed.current = true;
    window.history.replaceState(null, '', `${window.location.pathname}?m=${month}`);
    const token = q === '1' && sheetsToken();
    if (token && list.length) send(token); else setOut({ error: token ? 'אין מה לייצא בחודש הזה.' : 'גוגל לא קיבל אישור ליצור את הקובץ. לחץ שוב ואשר.' });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <MonthBar month={month} min={min > month ? month : min} max={now} onChange={(m) => { setMonth(m); setOut({}); }} />
      {list.length === 0 ? <p className="glass hr-none muted">אין אירועים של {person.name} בחודש הזה.</p> : (
        <>
          <div className="hr-export">
            {out.url
              ? <a className="btn cta-big hr-cta" href={out.url} target="_blank" rel="noreferrer">פתח בגוגל שיטס</a>
              : <button type="button" className="btn cta-big hr-cta" data-cta="primary" disabled={out.busy} onClick={onExport}>{out.busy ? 'מכין קובץ…' : <><FileIco />ייצוא כקובץ</>}</button>}
            <p className="small" role="status">
              {out.url && <span className="muted">הקובץ נשמר בגוגל דרייב שלך.</span>}
              {out.error && <><span className="warn">{out.error}</span> <button type="button" className="linkish" onClick={() => saveCsv(reportTitle(person.name, month), list)}>הורדה כקובץ CSV</button></>}
            </p>
          </div>
          <div className="glass hr-tablebox">
            <table className="hr-table">
              <caption className="sr-only">{reportTitle(person.name, month)}</caption>
              <thead><tr><th scope="col">תאריך</th><th scope="col">אירוע</th><th scope="col">שעות עבודה</th><th scope="col">סה״כ</th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id}>
                    <td><bdi>{dayMonth(r.date)}</bdi></td>
                    <th scope="row">{r.title}</th>
                    {r.start
                      ? <><td><bdi dir="ltr">{clock(r.start)}-{clock(r.end)}</bdi></td><td><bdi>{hoursNumber(minutesBetween(r.start, r.end))}</bdi></td></>
                      : <td colSpan={2} className="hr-miss">לא נרשם</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot><tr><th scope="row" colSpan={2}>סה״כ שעות החודש</th><td colSpan={2}><bdi>{hoursNumber(sumMinutes(list)).toLocaleString('he-IL')}</bdi></td></tr></tfoot>
            </table>
          </div>
        </>
      )}
    </>
  );
}
