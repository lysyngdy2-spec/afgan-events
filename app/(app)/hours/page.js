import Link from 'next/link';
import Ico from '@/components/Ico';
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
      <div className="head">{me.isAdmin && <Link href="/manage" className="round" aria-label="חזרה לניהול"><Ico name="back" /></Link>}<h1>{me.isAdmin ? 'השעות שלי' : 'שעות'}</h1></div>
      <MyHours rows={rows} now={today().slice(0, 7)} />
    </main>
  );
}
