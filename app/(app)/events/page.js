import { getMe, getClient } from '@/lib/session';
import EventsList from '@/components/EventsList';
import { today } from '@/lib/format';

export const dynamic = 'force-dynamic';

const FIELDS = 'id, title, event_date, setup_time, start_time, end_time, location, status, event_staff(user_id, status, profiles(name))';

export default async function Events({ searchParams }) {
  const { past: p } = await searchParams;
  const past = p === '1';
  // One round: both lists run alongside the role lookup (RLS decides which events come back).
  // Bounded both ways (uses the events(event_date, start_time) index): the next 200, and the latest 100 that passed.
  const supabase = await getClient();
  const now = today();
  const [me, next, old] = await Promise.all([
    getMe(),
    past ? { data: [] } : supabase.from('events').select(FIELDS).gte('event_date', now).order('event_date').order('start_time').limit(200),
    supabase.from('events').select('id, title, event_date, setup_time, start_time, location, status').lt('event_date', now)
      .order('event_date', { ascending: false }).order('start_time', { ascending: false }).limit(100),
  ]);
  if (next.error || old.error) throw next.error || old.error; // not "no events"

  return (
    <main className="page">
      <EventsList key={past ? 'past' : 'next'} events={next.data} old={old.data} past={past} today={now} me={{ canEdit: me.canEdit, userId: me.user.id }} />
    </main>
  );
}
