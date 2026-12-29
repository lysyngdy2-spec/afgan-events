'use client';
import Link from 'next/link';
import EventRow from './EventRow';
import Ico from './Ico';
import Stack, { useOpen } from './Stack';
import TodoPile from './TodoPile';
import { needsOf } from '@/lib/needs';
import { when } from '@/lib/format';

const SOON = 6;

export default function HomePiles({ me, events, later, hours }) {
  const { todo, waiting } = needsOf(events, me);
  // A worker's open question is on screen at once, as it always was.
  const state = useOpen('home', !me.canEdit && todo.length ? 'todo' : null);
  const names = [...new Set(waiting.map((w) => w.who.name))];
  return (
    <div className="piles">
      <TodoPile todo={todo} me={me} state={state} />
      {waiting.length > 0 && (
        <Stack id="waiting" state={state} title="עוד לא ענו" count={waiting.length} tone="yellow" sub={names.slice(0, 3).join(', ') + (names.length > 3 ? ` ועוד ${names.length - 3}` : '')}>
          {waiting.map((w) => (
            <Link key={w.key} href={`/events/${w.e.id}`} prefetch={false} className="r">
              <span className="r-t"><b>{w.who.name}</b><span>{w.e.title} · {when(w.e.event_date)}</span></span>
            </Link>
          ))}
        </Stack>
      )}
      {later.length > 0 ? (
        <Stack id="later" state={state} title="בהמשך" count={later.length} sub={`${later[0].title}, ${when(later[0].event_date)}`}>
          {later.slice(0, SOON).map((e) => <EventRow key={e.id} e={e} me={me} />)}
          <Link key="all" href="/events" className="r r-add">לכל האירועים<Ico name="go" size={18} /></Link>
        </Stack>
      ) : <Link href="/events" className="solid"><span className="r-t"><b>לכל האירועים</b><span>אין עוד אירועים בהמשך</span></span><Ico name="go" size={18} /></Link>}
      {hours && (
        <Link href="/manage" className="solid">
          <span className="r-t"><b>שעות הצוות</b><span>{hours.month}</span></span>
          <bdi className="r-sum">{hours.total}</bdi>
        </Link>
      )}
    </div>
  );
}
