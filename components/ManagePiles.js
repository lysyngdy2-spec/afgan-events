'use client';
import Link from 'next/link';
import Ico from './Ico';
import Stack, { useOpen } from './Stack';

const missing = (n) => (n === 1 ? 'חסרות שעות לאירוע אחד' : `חסרות שעות ל־${n} אירועים`);

// total is null, and only your own row has hours, for an admin who may not see the crew's.
export default function ManagePiles({ people, total, month, presets }) {
  const state = useOpen('manage', 'crew');
  return (
    <div className="piles">
      <Stack id="crew" state={state} title="הצוות" count={people.length} sub={total ? `${total} ב${month}` : 'תעריפים והרשאות'}>
        {people.map((p) => (
          <Link key={p.id} href={p.me ? '/hours' : `/hours/team/${p.id}`} prefetch={false} className="r">
            <span className="r-t"><b>{p.name}{p.me ? ' (אתה)' : ''}</b>{p.missing > 0 ? <span>{missing(p.missing)}</span> : p.me && !total && <span>השעות שלך ב{month}</span>}</span>
            {p.hours === undefined ? <Ico name="go" size={18} /> : <bdi className="r-sum">{p.hours}</bdi>}
          </Link>
        ))}
        <Link key="team" href="/team" className="r r-add">עובד חדש, תעריפים והרשאות<Ico name="go" size={18} /></Link>
      </Stack>
      <Link href="/inventory" className="solid"><span className="r-t"><b>ציוד</b><span>מה יש במחסן וכמה</span></span><Ico name="go" size={18} /></Link>
      <Stack id="presets" state={state} title="מפרטים" count={presets.length} sub="במות מוכנות לאירוע חדש">
        {presets.map((p) => <Link key={p.id} href={`/presets/${p.id}`} prefetch={false} className="r"><span className="r-t"><b>{p.name}</b></span><Ico name="go" size={18} /></Link>)}
        <Link key="new" href="/presets/new" className="r r-add"><Ico name="plus" />מפרט חדש</Link>
      </Stack>
    </div>
  );
}
