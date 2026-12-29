import { saveMember, setMemberActive } from '@/app/actions';

// One person's details: name, Gmail, role, rate and rights. Without m it adds someone new.
export default function MemberForm({ m, r }) {
  return (
    <form action={saveMember} className="r-form" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label>שם<input name="name" required defaultValue={m?.name} /></label>
      <label>ג׳ימייל<input name="email" type="email" dir="ltr" required defaultValue={m?.email} readOnly={!!m} /></label>
      <div className="grid3">
        <label>תפקיד<select name="role" defaultValue={m?.role || 'worker'}><option value="worker">עובד</option><option value="admin">מנהל</option></select></label>
        <label>תעריף<select name="rate_type" defaultValue={r?.rate_type || 'day'}><option value="day">יומי</option><option value="hour">שעתי</option></select></label>
        <label>סכום ₪<input name="rate" inputMode="numeric" defaultValue={r?.amount ?? ''} /></label>
      </div>
      <label style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, fontSize: 15, color: 'var(--text)' }}>
        <input type="checkbox" name="can_edit" defaultChecked={m?.can_edit_events} style={{ width: 22, height: 22 }} />יכול ליצור ולערוך אירועים (בלי לראות כסף)
      </label>
      <button className="btn">{m ? 'שמור' : 'הוסף לצוות'}</button>
    </form>
  );
}

export function AccessButton({ m }) {
  return (
    <form action={setMemberActive.bind(null, m.email, !m.active)} className="r-form">
      <button className="btn ghost" style={{ width: '100%' }}>{m.active ? 'השבת גישה' : 'החזר גישה'}</button>
    </form>
  );
}
