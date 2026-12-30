import FreshLink from '@/components/FreshLink';
import Link from 'next/link';
import Ico from '@/components/Ico';
import '@/components/stack.css';
import '@/components/hours.css';
import { requireHours, getClient } from '@/lib/session';
import { crewMonth } from '@/lib/hoursData';
import { initial, today } from '@/lib/format';
import { hoursText, isMonth, monthLabel } from '@/lib/hours';

export const dynamic = 'force-dynamic';

export default async function TeamHours({ searchParams }) {
  const now = today().slice(0, 7);
  const m = (await searchParams).m;
  const month = isMonth(m) && m <= now ? m : now;
  const supabase = await getClient();
  const [, by, { data: people, error }] = await Promise.all([
    requireHours(),
    crewMonth(supabase, month),
    supabase.from('profiles').select('id, name, members(role, active), event_staff(user_id)').order('name').limit(1, { referencedTable: 'event_staff' }),
  ]);
  if (error) throw error;
  // Active workers, plus managers who are ever put on events. Someone who left stays while the month has hours of theirs.
  const list = people.filter((p) => by[p.id]?.minutes || (p.members?.active && (p.members.role !== 'admin' || p.event_staff.length)));

  return (
    <main className="page">
      <div className="head"><Link href="/manage" className="round" aria-label="חזרה לניהול"><Ico name="back" /></Link><h1>שעות הצוות</h1></div>
      <section className="hr-block" aria-labelledby="hr-month">
        <h2 id="hr-month" className="hr-sub">{monthLabel(month)}</h2>
        <div className="glass hr-card">
          {list.map((p, i) => {
            const { minutes = 0, missing = 0 } = by[p.id] || {};
            return (
              <FreshLink key={p.id} href={`/hours/team/${p.id}${month === now ? '' : `?m=${month}`}`} className="hr-person">
                <span className={`avatar c${i % 4}`} aria-hidden="true">{initial(p.name)}</span>
                <span className="hr-main">
                  <b>{p.name}</b>
                  {missing > 0 && <span>{missing === 1 ? 'אירוע אחד בלי שעות' : `${missing} אירועים בלי שעות`}</span>}
                </span>
                <span className={`hr-sum${minutes ? '' : ' none'}`}>{hoursText(minutes)}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
              </FreshLink>
            );
          })}
          {list.length === 0 && <p className="muted hr-empty">עוד אין עובדים ברשימה. מוסיפים אותם במסך הצוות.</p>}
        </div>
      </section>
    </main>
  );
}
