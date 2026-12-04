'use client';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { hm } from '@/lib/format';
import './events-list.css';

const TZ = 'Asia/Jerusalem';
const DAY = 86400000;
// Dates are plain 'YYYY-MM-DD' strings; doing the maths in UTC keeps it free of DST jumps.
const utc = (d) => Date.parse(d + 'T00:00:00Z');
const addDays = (d, n) => new Date(utc(d) + n * DAY).toISOString().slice(0, 10);
const weekday = (d) => new Date(utc(d)).getUTCDay(); // 0 = Sunday, the first day of the Israeli week
const shortDay = (d) => new Date(d + 'T12:00:00').toLocaleDateString('he-IL', { weekday: 'short', timeZone: TZ }).replace('יום ', '');
const monthLabel = (d) => new Date(d + 'T12:00:00').toLocaleDateString('he-IL', { month: 'long', year: 'numeric', timeZone: TZ });

// Upcoming events read best by how soon they are: today, tomorrow, the rest of this week,
// next week, then one group per month. Past events are simply by month, newest first.
function groupKey(d, today, past) {
  if (past) return { key: d.slice(0, 7), label: monthLabel(d) };
  if (d === today) return { key: 'today', label: 'היום' };
  const tomorrow = addDays(today, 1);
  if (d === tomorrow) return { key: 'tomorrow', label: 'מחר' };
  const weekEnd = addDays(today, 6 - weekday(today)); // Saturday of this week
  if (d <= weekEnd) return { key: 'week', label: 'השבוע' };
  if (d <= addDays(weekEnd, 7)) return { key: 'next', label: 'שבוע הבא' };
  return { key: d.slice(0, 7), label: monthLabel(d) };
}

// One short, honest status per row. Editors care about crew; workers care about their own answer.
function statusOf(e, me) {
  const crew = e.event_staff.filter((s) => s.status !== 'declined');
  if (me.canEdit) {
    if (!crew.length) return { tone: 'red', text: 'בלי צוות', key: 'nocrew' };
    const pending = crew.filter((s) => s.status === 'pending').length;
    if (pending) return { tone: 'amber', text: pending === 1 ? 'ממתין 1' : `${pending} ממתינים`, key: 'pending' };
    return { tone: 'mint', text: `${crew.length} בצוות`, key: 'ready' };
  }
  const st = e.event_staff.find((s) => s.user_id === me.userId)?.status;
  if (st === 'pending') return { tone: 'amber', text: 'ממתין לך', key: 'pending' };
  if (st === 'confirmed') return { tone: 'mint', text: 'אישרת', key: 'mine' };
  if (st === 'declined') return { tone: 'muted', text: 'לא מגיע', key: 'declined' };
  return null;
}

// Each filter tests the event and its row status. Editors get the problems worth chasing.
const FILTERS = {
  editor: [
    { key: 'all', label: 'הכל' },
    { key: 'nocrew', label: 'בלי צוות', test: (e, s) => s?.key === 'nocrew' },
    { key: 'declined', label: 'צריך מחליף', test: (e) => e.event_staff.some((x) => x.status === 'declined') },
    { key: 'pending', label: 'ממתין לאישור', test: (e, s) => s?.key === 'pending' },
  ],
  worker: [
    { key: 'all', label: 'הכל' },
    { key: 'mine', label: 'שלי', test: (e, s) => s?.key === 'mine' || s?.key === 'pending' },
    { key: 'pending', label: 'מחכה לתשובה שלי', test: (e, s) => s?.key === 'pending' },
  ],
};

const SearchIco = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>;

function Row({ e, me, cancelled }) {
  const st = cancelled ? null : statusOf(e, me);
  const arrive = hm(e.setup_time || e.start_time);
  return (
    <Link href={`/events/${e.id}`} prefetch={false} className={`ev-row${cancelled ? ' off' : ''}`}>
      <span className="ev-date" aria-hidden="true">
        <b>{Number(e.event_date.slice(8))}</b>
        <span>{shortDay(e.event_date)}</span>
      </span>
      <span className="ev-main">
        <b>{e.title}</b>
        <span>
          {cancelled ? 'בוטל' : <>הקמה <bdi>{arrive}</bdi></>}
          {e.location ? <> · {e.location}</> : null}
        </span>
      </span>
      {st && <span className={`ev-st ${st.tone}`}><i aria-hidden="true" />{st.text}</span>}
    </Link>
  );
}

export default function EventsList({ events, me, past, today, initialFilter = 'all' }) {
  const filters = FILTERS[me.canEdit ? 'editor' : 'worker'];
  const [filter, setFilter] = useState(filters.some((f) => f.key === initialFilter) ? initialFilter : 'all');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());

  const { live, cancelled } = useMemo(() => {
    const live = [], cancelled = [];
    // Same-day events in the order they start (the query only sorts by date).
    const dir = past ? -1 : 1;
    const sorted = [...events].sort((a, b) => dir * (a.event_date.localeCompare(b.event_date) || (a.start_time || '').localeCompare(b.start_time || '')));
    for (const e of sorted) (e.status === 'cancelled' ? cancelled : live).push(e);
    return { live, cancelled };
  }, [events, past]);

  const counts = useMemo(() => {
    const c = {};
    for (const f of filters) c[f.key] = f.test ? live.filter((e) => f.test(e, statusOf(e, me))).length : live.length;
    return c;
  }, [live, filters, me]);

  const matches = (e) => !q || `${e.title} ${e.location || ''}`.toLowerCase().includes(q);
  const active = filters.find((f) => f.key === filter);
  const shown = live.filter((e) => matches(e) && (!active.test || active.test(e, statusOf(e, me))));
  const shownCancelled = filter === 'all' ? cancelled.filter(matches) : [];

  const groups = [];
  for (const e of shown) {
    const g = groupKey(e.event_date, today, past);
    const last = groups[groups.length - 1];
    if (last?.key === g.key) last.list.push(e);
    else groups.push({ ...g, list: [e] });
  }

  return (
    <div className="ev-list">
      <div className="ev-tools">
        <label className="ev-search">
          <SearchIco />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="חיפוש לפי שם או מקום" aria-label="חיפוש אירוע" enterKeyHint="search" />
        </label>
        {!past && live.length > 0 && (
          <div className="ev-filters" role="group" aria-label="סינון">
            {filters.filter((f) => f.key === 'all' || counts[f.key] > 0 || f.key === filter).map((f) => (
              <button key={f.key} type="button" className={`chip${filter === f.key ? ' on' : ''}`} aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.label} <bdi className="n">{counts[f.key]}</bdi>
              </button>
            ))}
          </div>
        )}
      </div>

      {groups.length === 0 && (
        <p className="muted ev-empty">
          {q ? 'לא נמצא אירוע בשם או במקום הזה.' : filter !== 'all' ? 'אין אירועים בסינון הזה.' : past ? 'אין אירועים שעברו.' : 'אין אירועים קרובים.'}
        </p>
      )}

      {groups.map((g) => (
        <section key={g.key} className="ev-group" aria-label={g.label}>
          <h2><span>{g.label}</span><bdi>{g.list.length}</bdi></h2>
          <div className="glass ev-card">
            {g.list.map((e) => <Row key={e.id} e={e} me={me} />)}
          </div>
        </section>
      ))}

      {shownCancelled.length > 0 && (
        <details className="ev-cancelled" open={!!q}>
          <summary>בוטלו <bdi>{shownCancelled.length}</bdi></summary>
          <div className="glass ev-card">
            {shownCancelled.map((e) => <Row key={e.id} e={e} me={me} cancelled />)}
          </div>
        </details>
      )}
    </div>
  );
}
