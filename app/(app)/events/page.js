import Link from 'next/link';
import FreshLink from '@/components/FreshLink';
import { getMe, getClient } from '@/lib/session';
import EventsList from '@/components/EventsList';
import { today } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Events({ searchParams }) {
  const past = (await searchParams).past === '1';
  // One round: the list query runs alongside the role lookup (RLS decides which events come back).
  // Bounded both ways (uses the events(event_date, start_time) index): upcoming = the next 200,
  // cancelled ones included; past = the latest 100, newest first.
  const supabase = await getClient();
  let q = supabase.from('events').select('id, title, event_date, setup_time, start_time, end_time, location, status, event_staff(user_id, status)');
  q = past
    ? q.lt('event_date', today()).order('event_date', { ascending: false }).order('start_time', { ascending: false }).limit(100)
    : q.gte('event_date', today()).order('event_date').order('start_time').limit(200);
  const [me, { data: events, error }] = await Promise.all([getMe(), q]);
  if (error) throw error; // not "no events"

  const f = (await searchParams).f;
  return (
    <main className="page">
      <h1 className="display" style={{ fontSize: 30 }}>אירועים</h1>
      <nav className="ev-seg" aria-label="תצוגה">
        <Link href="/events" aria-current={past ? undefined : 'page'} replace>קרובים</Link>
        <Link href="/events?past=1" aria-current={past ? 'page' : undefined} replace>שעברו</Link>
      </nav>
      {me.canEdit && !past && <FreshLink href="/events/new" className="btn cta-big" data-cta="primary"><span className="ico"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>אירוע חדש</FreshLink>}
      <EventsList events={events || []} past={past} today={today()} initialFilter={f} me={{ canEdit: me.canEdit, userId: me.user.id }} />
    </main>
  );
}
