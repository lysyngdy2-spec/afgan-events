import HoursTabs from '@/components/HoursTabs';
import MyHours from '@/components/MyHours';
import { getMe } from '@/lib/session';
import { personHours } from '@/lib/hoursData';
import { today } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Hours() {
  const me = await getMe();
  const rows = await personHours(me.supabase, me.user.id);
  return (
    <main className="page">
      <h1 className="display" style={{ fontSize: 30 }}>שעות עבודה</h1>
      {me.isAdmin && <HoursTabs on="mine" />}
      <MyHours rows={rows} now={today().slice(0, 7)} />
    </main>
  );
}
