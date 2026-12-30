import ManagePiles from '@/components/ManagePiles';
import '@/components/stack.css';
import { requireAdmin, getClient } from '@/lib/session';
import { crewMonth } from '@/lib/hoursData';
import { hoursNumber, hoursText } from '@/lib/hours';
import { today } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function Manage() {
  const supabase = await getClient();
  const [me, by, people, presets] = await Promise.all([
    requireAdmin(),
    crewMonth(supabase, today().slice(0, 7)),
    supabase.from('profiles').select('id, name, members(role, active), event_staff(user_id)').order('name').limit(1, { referencedTable: 'event_staff' }),
    supabase.from('spec_presets').select('id, name').order('name'),
  ]);
  if (people.error || presets.error) throw people.error || presets.error;
  // Active workers, plus managers who are ever put on events. Someone who left stays while the month has hours of theirs.
  const list = people.data.filter((p) => by[p.id]?.minutes || (p.members?.active && (p.members.role !== 'admin' || p.event_staff.length)));
  // Everyone else's numbers never leave the server for an admin who may not see them.
  const shows = (id) => me.seesHours || id === me.user.id;
  return (
    <main className="page">
      <div className="head"><h1>ניהול</h1></div>
      <ManagePiles presets={presets.data}
        month={new Date().toLocaleDateString('he-IL', { month: 'long', timeZone: 'Asia/Jerusalem' })}
        total={me.seesHours ? hoursText(Object.values(by).reduce((t, h) => t + h.minutes, 0)) : null}
        people={list.map((p) => ({ id: p.id, name: p.name, me: p.id === me.user.id, ...(shows(p.id) && { missing: by[p.id]?.missing || 0, hours: hoursNumber(by[p.id]?.minutes || 0).toLocaleString('he-IL') }) }))} />
    </main>
  );
}
