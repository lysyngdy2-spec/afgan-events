import Link from 'next/link';
import Ico from '@/components/Ico';
import TeamPiles from '@/components/TeamPiles';
import '@/components/stack.css';
import { requireAdmin, getClient } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Team() {
  // Role lookup and the three admin-only reads in one round (RLS returns nothing to non-admins).
  const supabase = await getClient();
  const [me, { data: members, error }, { data: rates }, { data: profiles }] = await Promise.all([
    requireAdmin(),
    supabase.from('members').select('email, name, role, can_edit_events, active').order('active', { ascending: false }).order('name'),
    supabase.from('rates').select('email, rate_type, amount'),
    supabase.from('profiles').select('email'),
  ]);
  if (error) throw error;
  const rateBy = Object.fromEntries((rates || []).map((r) => [r.email, r]));
  const joined = new Set((profiles || []).map((p) => p.email));
  return (
    <main className="page">
      <div className="head"><Link href="/manage" className="round" aria-label="חזרה לניהול"><Ico name="back" /></Link><h1>עובדים והרשאות</h1></div>
      <TeamPiles screen="team" add myEmail={me.profile.email} members={members.map((m) => ({ ...m, rate: rateBy[m.email] || null, joined: joined.has(m.email) }))} />
    </main>
  );
}
