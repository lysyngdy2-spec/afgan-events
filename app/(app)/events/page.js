import Link from 'next/link';
import { getMe } from '@/lib/session';
import EventsList from '@/components/EventsList';
import { today } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Events({ searchParams }) {
  const me = await getMe();
  const past = (await searchParams).past === '1';
  let q = me.supabase.from('events').select('id, title, event_date, setup_time, start_time, end_time, location, status, event_staff(user_id, status)');
  q = past ? q.lt('event_date', today()).order('event_date', { ascending: false }) : q.gte('event_date', today()).order('event_date');
  const { data: events } = await q.limit(200);

  const f = (await searchParams).f;
  return (
    <main className="page">
      <h1 className="display" style={{ fontSize: 30 }}>אירועים</h1>
      <nav className="ev-seg" aria-label="תצוגה">
        <Link href="/events" aria-current={past ? undefined : 'page'} replace>קרובים</Link>
        <Link href="/events?past=1" aria-current={past ? 'page' : undefined} replace>שעברו</Link>
      </nav>
      {me.canEdit && !past && <Link href="/events/new" className="btn cta-big" data-cta="primary"><span className="ico"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>אירוע חדש</Link>}
      <EventsList events={events || []} past={past} today={today()} initialFilter={f} me={{ canEdit: me.canEdit, userId: me.user.id }} />
    </main>
  );
}
