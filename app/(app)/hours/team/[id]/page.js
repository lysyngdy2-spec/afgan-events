import Link from 'next/link';
import { notFound } from 'next/navigation';
import HoursReport from '@/components/HoursReport';
import { requireAdmin, getClient } from '@/lib/session';
import { personHours } from '@/lib/hoursData';
import { today } from '@/lib/format';
import { isMonth } from '@/lib/hours';

export const dynamic = 'force-dynamic';

export default async function WorkerHours({ params, searchParams }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const now = today().slice(0, 7);
  const m = (await searchParams).m;
  const supabase = await getClient();
  const [me, { data: person }, rows] = await Promise.all([
    requireAdmin(),
    supabase.from('profiles').select('id, name').eq('id', id).maybeSingle(),
    personHours(supabase, id),
  ]);
  if (!person) notFound();
  return (
    <main className="page">
      <Link href="/hours/team" className="small hr-back">→ כל העובדים</Link>
      <h1 className="display" style={{ fontSize: 30 }}>{person.name}</h1>
      <HoursReport person={person} rows={rows} now={now} initialMonth={isMonth(m) && m <= now ? m : now} email={me.profile.email} />
    </main>
  );
}
