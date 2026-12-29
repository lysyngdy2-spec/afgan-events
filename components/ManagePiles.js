'use client';
import Link from 'next/link';
import GearCameraButton from './GearCameraButton';
import Ico from './Ico';
import ImportGearList from './ImportGearList';
import Stack, { useOpen } from './Stack';

const missing = (n) => (n === 1 ? 'חסרות שעות לאירוע אחד' : `חסרות שעות ל־${n} אירועים`);

export default function ManagePiles({ people, total, month, gear, presets }) {
  const state = useOpen('manage', 'crew');
  return (
    <div className="piles">
      <Stack id="crew" state={state} title="הצוות" count={people.length} sub={`${total} ב${month}`}>
        {people.map((p) => (
          <Link key={p.id} href={p.me ? '/hours' : `/hours/team/${p.id}`} prefetch={false} className="r">
            <span className="r-t"><b>{p.name}{p.me ? ' (אתה)' : ''}</b>{p.missing > 0 && <span>{missing(p.missing)}</span>}</span>
            <bdi className="r-sum">{p.hours}</bdi>
          </Link>
        ))}
        <Link key="team" href="/team" className="r r-add">עובד חדש, תעריפים והרשאות<Ico name="go" size={18} /></Link>
      </Stack>
      <Stack id="gear" state={state} title="מחסן" sub={gear ? `${gear} סוגי ציוד` : 'עוד ריק'}>
        <Link href="/inventory" className="r"><span className="r-t"><b>מה יש במחסן</b><span>רשימה וכמויות</span></span><Ico name="go" size={18} /></Link>
        <GearCameraButton label="צילום ציוד חדש" sub="מצלמים ונותנים לו שם" />
        <ImportGearList />
      </Stack>
      <Stack id="presets" state={state} title="מפרטים" count={presets.length} sub="במות מוכנות לאירוע חדש">
        {presets.map((p) => <Link key={p.id} href={`/presets/${p.id}`} prefetch={false} className="r"><span className="r-t"><b>{p.name}</b></span><Ico name="go" size={18} /></Link>)}
        <Link key="new" href="/presets/new" className="r r-add"><Ico name="plus" />מפרט חדש</Link>
      </Stack>
    </div>
  );
}
