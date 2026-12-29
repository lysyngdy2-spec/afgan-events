'use client';
import Link from 'next/link';
import { useDeferredValue, useMemo, useState } from 'react';
import { dayCount, hm, wazeUrl, when } from '@/lib/format';
import { myStatus, needsOf } from '@/lib/needs';
import EventRow from './EventRow';
import FreshLink from './FreshLink';
import Ico from './Ico';
import Stack, { useOpen } from './Stack';
import TodoPile from './TodoPile';

const PAST = 12; // the rest is one tap further, in its own screen
const utc = (d) => new Date(d + 'T00:00:00Z');
const month = (d, today) => utc(d).toLocaleDateString('he-IL', { month: 'long', timeZone: 'UTC', ...(d.slice(0, 4) !== today.slice(0, 4) && dayCount(d) < 0 ? { year: 'numeric' } : {}) });

// Upcoming: the rest of this week (it ends on Saturday), next week, then month by month.
function groupsOf(list, today, past) {
  const left = 6 - utc(today).getUTCDay();
  const groups = [];
  for (const e of list) {
    const n = dayCount(e.event_date);
    const [key, name] = !past && n <= left ? ['week', 'עוד השבוע'] : !past && n <= left + 7 ? ['next', 'שבוע הבא'] : [e.event_date.slice(0, 7), month(e.event_date, today)];
    const last = groups.at(-1);
    if (last?.key === key) last.list.push(e); else groups.push({ key, name, list: [e] });
  }
  return groups;
}

const byDate = (a, b) => a.event_date.localeCompare(b.event_date) || (a.start_time || '').localeCompare(b.start_time || '');

export default function EventsList({ events, old, me, past, today }) {
  const [query, setQuery] = useState(null); // null = search closed
  const q = useDeferredValue((query || '').trim().toLowerCase());
  const { on, was, next, groups, todo } = useMemo(() => {
    const on = events.filter((e) => e.status !== 'cancelled').sort(byDate);
    const was = [...old, ...events.filter((e) => e.status === 'cancelled')].sort((a, b) => byDate(b, a));
    const next = past ? null : on.find((e) => me.canEdit || myStatus(e, me) !== 'declined');
    return { on, was, next, groups: past ? groupsOf(was, today, true) : groupsOf(on.filter((e) => e !== next), today), todo: past ? [] : needsOf(on, me).todo };
  }, [events, old, me, past, today]);
  const state = useOpen(past ? 'past' : 'events', past ? groups[0]?.key : null);

  const found = q ? [...on, ...was].filter((e) => `${e.title} ${e.location || ''}`.toLowerCase().includes(q)) : [];

  return (
    <>
      <div className="head">
        {query !== null
          ? <input className="find" type="search" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="שם או מקום" aria-label="חיפוש אירוע" enterKeyHint="search" />
          : past ? <Link href="/events" className="back"><Ico name="back" />אירועים</Link> : <h1>אירועים</h1>}
        <button type="button" className="round" aria-label={query === null ? 'חיפוש' : 'סגירת החיפוש'} onClick={() => setQuery(query === null ? '' : null)}><Ico name={query === null ? 'search' : 'close'} /></button>
        {me.canEdit && query === null && !past && <FreshLink href="/events/new" className="btn accent" aria-label="אירוע חדש"><Ico name="plus" />חדש</FreshLink>}
      </div>

      {query !== null ? (
        q ? (
          found.length ? <div className="flat">{found.map((e) => <EventRow key={e.id} e={e} me={me} quiet={e.event_date < today} />)}</div>
            : <p className="muted" role="status">לא נמצא אירוע בשם או במקום הזה.</p>
        ) : <p className="muted">כותבים שם של אירוע או מקום.</p>
      ) : (
        <>
          {past && <section className="next"><h1 className="next-when">מה שהיה</h1></section>}
          {next && (
            <section className="next" aria-label="האירוע הבא">
              <FreshLink href={`/events/${next.id}`}>
                <p className="next-when">{when(next.event_date)} <bdi>{hm(next.setup_time || next.start_time)}</bdi></p>
                <h2>{next.title}</h2>
                <p className="muted">{next.setup_time ? 'הקמה' : 'התחלה'}{next.location ? ` · ${next.location}` : ''}</p>
              </FreshLink>
              <div className="two">
                {next.location && <a className="btn" href={wazeUrl(next.location)} target="_blank" rel="noreferrer">נווט בוויז</a>}
                <Link href={`/events/${next.id}`} prefetch={false} className="btn ghost">פרטים</Link>
              </div>
            </section>
          )}
          {!next && !past && <p className="muted">אין אירועים קרובים.</p>}
          {past && !groups.length && <p className="muted">עוד אין אירועים שעברו.</p>}
          <div className="piles">
            <TodoPile todo={todo} me={me} state={state} />
            {groups.map((g) => (
              <Stack key={g.key} id={g.key} state={state} title={g.name} count={g.list.length} sub={past ? g.list[0].title : `${g.list[0].title}, ${when(g.list[0].event_date)}`}>
                {g.list.map((e) => <EventRow key={e.id} e={e} me={me} quiet={past} />)}
              </Stack>
            ))}
            {!past && was.length > 0 && (
              <Stack id="old" state={state} title="מה שהיה" tone="dim" sub="אירועים שעברו ובוטלו">
                {was.slice(0, PAST).map((e) => <EventRow key={e.id} e={e} me={me} quiet />)}
                {was.length > PAST && <Link key="all" href="/events?past=1" className="r r-add">כל מה שהיה<Ico name="go" size={18} /></Link>}
              </Stack>
            )}
          </div>
        </>
      )}
    </>
  );
}
