'use client';
import MemberForm, { AccessButton } from './MemberForm';
import Stack, { useOpen } from './Stack';
import { shekel } from '@/lib/format';

const roleOf = (m) => (m.role === 'admin' ? 'מנהל' : m.can_edit_events ? 'עובד ועורך אירועים' : 'עובד');
const lineOf = (m) => [m.active ? null : 'בלי גישה', roleOf(m), m.rate && `${shekel(m.rate.amount)} ל${m.rate.rate_type === 'hour' ? 'שעה' : 'יום'}`, m.joined ? null : 'עוד לא נכנס'].filter(Boolean).join(' · ');

// screen = where it is shown: the whole team, or one person's page (then the pile is about them).
export default function TeamPiles({ screen, members, myEmail, add }) {
  const state = useOpen(screen);
  return (
    <div className="piles">
      {members.map((m) => (
        <Stack key={m.email} id={m.email} state={state} title={add ? m.name : 'תעריף והרשאות'} sub={lineOf(m)}>
          <MemberForm m={m} r={m.rate} />
          {m.email !== myEmail && <AccessButton key="off" m={m} />}
        </Stack>
      ))}
      {add && (
        <Stack id="new" state={state} title="עובד חדש" sub="נכנס עם הג׳ימייל שלו">
          <div><p className="r-text muted">אחרי השמירה, שלח לו את הקישור לאפליקציה. הוא נכנס עם הג׳ימייל שרשמת כאן.</p><MemberForm /></div>
        </Stack>
      )}
    </div>
  );
}
