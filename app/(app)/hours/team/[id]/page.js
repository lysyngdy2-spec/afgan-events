import Link from 'next/link';
import { notFound } from 'next/navigation';
import HoursReport from '@/components/HoursReport';
import Ico from '@/components/Ico';
import TeamPiles from '@/components/TeamPiles';
import '@/components/stack.css';
import { requireAdmin, getClient } from '@/lib/session';
import { personHours } from '@/lib/hoursData';
import { today } from '@/lib/format';
import { isMonth } from '@/lib/hours';

export const dynamic = 'force-dynamic';

// The hours are only for who may see them. Any other admin gets the person's rate and permissions here.
export default async function WorkerHours({ params, searchParams }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const now = today().slice(0, 7);
  const m = (await searchParams).m;
  const supabase = await getClient();
  const [me, { data: person }, rows, { data: rates }] = await Promise.all([
    requireAdmin(),
    supabase.from('profiles').select('id, name, email, members(email, name, role, can_edit_events, active)').eq('id', id).maybeSingle(),
    personHours(supabase, id),
    supabase.from('rates').select('email, rate_type, amount'),
  ]);
  if (!person) notFound();
  return (
    <main className="page">
      <div className="head"><Link href="/manage" className="round" aria-label="חזרה לניהול"><Ico name="back" /></Link><h1>{person.name}</h1></div>
      {me.seesHours && <HoursReport person={{ id: person.id, name: person.name }} rows={rows} now={now} initialMonth={isMonth(m) && m <= now ? m : now} email={me.profile.email} />}
      {person.members && <TeamPiles screen={`member-${id}`} myEmail={me.profile.email} members={[{ ...person.members, rate: (rates || []).find((r) => r.email === person.email) || null, joined: true }]} />}
    </main>
  );
}
