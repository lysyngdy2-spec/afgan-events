'use client';
import Link from 'next/link';
import CalendarLinks from './CalendarLinks';
import GearCameraButton from './GearCameraButton';
import Ico from './Ico';
import PushToggle from './PushToggle';
import ReplayTour from './ReplayTour';
import SignOutButton from './SignOutButton';
import Stack, { useOpen } from './Stack';

export default function MePiles({ email, phone, token, savePhone, rotateToken, camera }) {
  const state = useOpen('me');
  return (
    <div className="piles">
      <Stack id="push" state={state} title="התראות" sub="שיבוץ חדש ותזכורת לצאת לאירוע"><PushToggle /></Stack>
      <Stack id="cal" state={state} title="חיבור ליומן" sub="כל אירוע נכנס ליומן לבד">
        <div className="r-form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p className="small muted">עושים את זה פעם אחת. מאז כל אירוע שלך נכנס ליומן, עם תזכורת שבוע לפני, יום לפני ו־3 שעות לפני.</p>
          {token ? <CalendarLinks token={token} /> : <p className="small warn">הקישור ליומן לא נטען. רענן ונסה שוב.</p>}
          <p className="small muted">באנדרואיד זה לא נפתח? מעתיקים את הקישור ומדביקים בגוגל קלנדר במחשב, תחת "יומנים אחרים", "מכתובת אתר".</p>
        </div>
        <form key="new" action={rotateToken} className="r-form"><button className="btn ghost" style={{ width: '100%', fontSize: 14 }}>הקישור דלף? צור קישור חדש</button></form>
      </Stack>
      <Link href="/claude" className="solid"><span className="r-t"><b>חיבור לקלוד</b><span>אומרים לו שיש אירוע, והוא נכנס לאפליקציה</span></span><Ico name="go" size={18} /></Link>
      <Stack id="phone" state={state} title="הטלפון שלי" sub={phone ? <bdi>{phone}</bdi> : 'כדי שהצוות יוכל להתקשר אליך'}>
        <form action={savePhone} className="r-form" style={{ display: 'flex', gap: 8 }}>
          <input name="phone" type="tel" dir="ltr" defaultValue={phone || ''} aria-label="מספר טלפון" autoComplete="tel" />
          <button className="btn" style={{ flexShrink: 0 }}>שמור</button>
        </form>
      </Stack>
      {camera && <Stack id="gear" state={state} title="ציוד חדש" sub="מצלמים והוא נכנס למחסן"><GearCameraButton /></Stack>}
      <Stack id="more" state={state} title="עוד" sub="הדרכה והתנתקות">
        <div className="r-form"><ReplayTour /></div>
        <div className="r-form"><p className="small muted" style={{ marginBottom: 10 }}>מחובר עם <bdi>{email}</bdi></p><SignOutButton /></div>
      </Stack>
    </div>
  );
}
