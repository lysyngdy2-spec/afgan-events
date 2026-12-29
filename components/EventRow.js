import Link from 'next/link';
import { dayName, hm, shortDate } from '@/lib/format';
import { tagOf } from '@/lib/needs';
import './stack.css';

// One event in a list: the day, the name, when to arrive and where. A word at the end only when
// something is missing. quiet = no word at all (past events, and rows that already carry buttons).
export default function EventRow({ e, me, quiet }) {
  const tag = quiet || e.status === 'cancelled' ? null : tagOf(e, me);
  const day = dayName(e.event_date);
  return (
    <Link href={`/events/${e.id}`} prefetch={false} className={`r${e.status === 'cancelled' ? ' off' : ''}`}>
      <span className="r-day"><span className="sr-only">{day} {shortDate(e.event_date)}</span><b aria-hidden="true">{Number(e.event_date.slice(8))}</b><span aria-hidden="true">{day.replace('יום ', '')}</span></span>
      <span className="r-t"><b>{e.title}</b><span>{e.status === 'cancelled' ? 'בוטל' : <bdi>{hm(e.setup_time || e.start_time)}</bdi>}{e.location ? ` · ${e.location}` : ''}</span></span>
      {tag && <span className={`r-tag ${tag.tone}`}>{tag.text}</span>}
    </Link>
  );
}
