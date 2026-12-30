import HomeView from '@/components/HomeView';
import { getMe, getClient } from '@/lib/session';
import { upcomingEvents } from '@/lib/data';
import { crewMonth } from '@/lib/hoursData';
import { today } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Home() {
  // None of these queries depend on who you are (RLS decides what comes back), so all of them run alongside the profile lookup
  // instead of after it. On a cold open that saves a whole round of database waiting.
  const supabase = await getClient();
  const eventsP = upcomingEvents(supabase);
  const hoursP = crewMonth(supabase, today().slice(0, 7));
  eventsP.catch(() => {});
  hoursP.catch(() => {});
  const me = await getMe();
  const [events, hours] = await Promise.all([eventsP, me.seesHours ? hoursP : null]);
  return <HomeView me={me} events={events} hours={hours} />;
}
