'use client';
import { useState } from 'react';
import TourSheet from './TourSheet';

// First-login tour. Each slide is a small animated scene of the real screen it explains,
// so people learn by seeing the move, not by reading. Role decides which slides appear.
const SLIDES = [
  { id: 'hi', roles: 'all', title: (n) => `ברוך הבא, ${n}`, text: 'כל האירועים של אפגן במקום אחד: מתי, איפה, מי בצוות ואיזה ציוד. שתי דקות ואתה מכיר הכל.', Scene: Hello },
  { id: 'next', roles: 'all', title: () => 'האירוע הבא שלך, ראשון במסך', text: 'במסך הבית תמיד מחכה האירוע הקרוב: כמה ימים נשארו, מתי להגיע להקמה, ונסיעה בוויז בלחיצה.', Scene: NextCard },
  { id: 'answer', roles: 'all', title: () => 'שיבצו אותך? עונים בלחיצה', text: 'כשמשבצים אותך מופיע כרטיס. "מגיע" או "לא יכול", וניר רואה מיד. אפשר לשנות תשובה עד האירוע.', Scene: Answer },
  { id: 'cal', roles: 'all', title: () => 'הכל נכנס ליומן לבד', text: 'בפרופיל מחברים פעם אחת את היומן של הטלפון. מאז כל שיבוץ נכנס עם תזכורת שבוע לפני, יום לפני ו־3 שעות לפני.', Scene: Calendar },
  { id: 'build', roles: 'edit', title: () => 'בוחרים ציוד בשלוש נגיעות', text: 'פותחים הגברה, תאורה או וידאו, פותחים את הסוג, ומוסיפים בפלוס. שורה סגורה מראה מה כבר נבחר. מפרט שחוזר על עצמו שומרים, ובאירוע הבא מתחילים ממנו.', Scene: Build },
  { id: 'clash', roles: 'edit', title: () => 'התנגשויות נצבעות באדום', text: 'עובד שכבר משובץ באותן שעות, או ציוד שתפוס באירוע אחר, מסומנים באדום עוד לפני השמירה.', Scene: Clash },
  { id: 'hours', roles: 'all', title: () => 'רושמים שעות אחרי האירוע', text: 'אחרי כל אירוע רושמים משעה עד שעה, והאפליקציה מסכמת את החודש. בסוף כל חודש ניר מקבל דוח של כל העובדים.', Scene: Hours },
  { id: 'go', roles: 'all', title: () => 'זהו, אפשר להתחיל', text: 'את ההדרכה הזאת אפשר לראות שוב בכל רגע מהפרופיל.', Scene: Go },
];

export default function Tour({ name, role, onDone }) {
  const slides = SLIDES.filter((s) => s.roles === 'all' || (s.roles === 'edit' && role !== 'worker') || (s.roles === 'admin' && role === 'admin'));
  const [i, setI] = useState(0);
  const [dir, setDir] = useState(1);
  const first = (name || '').split(' ')[0] || 'חבר';
  const last = i === slides.length - 1;
  const go = (d) => { setDir(d); setI((x) => Math.max(0, Math.min(slides.length - 1, x + d))); };
  const S = slides[i];
  return (
    <TourSheet slides={slides.map((s) => s.id)} i={i} dir={dir} go={go} onClose={onDone} closeLabel={!last && 'דלג'} title={S.title(first)} text={S.text} scene={<S.Scene />}>
      <button type="button" className="btn" style={{ flex: 1 }} onClick={() => (last ? onDone() : go(1))}>{last ? 'יאללה, מתחילים' : 'הבא'}</button>
    </TourSheet>
  );
}

function Hello() {
  return (
    <div className="sc-hello">
      <img src="/icons/logo-white.png" alt="" width="96" height="96" />
      <div className="eq">{Array.from({ length: 9 }, (_, j) => <span key={j} style={{ animationDelay: `${(j * 97) % 600 - 600}ms` }} />)}</div>
    </div>
  );
}

function NextCard() {
  return (
    <div className="sc-next">
      <div className="mock glass-amber">
        <div className="row"><b className="display" style={{ color: 'var(--amber)', fontSize: 22 }}>עוד 3 ימים</b><span className="small" style={{ color: '#E8DCC4' }}>חמישי 28.11</span></div>
        <b style={{ fontSize: 16 }}>חתונה כהן · אולמי הגן</b>
        <div className="grid2"><span className="pill">להגיע ב <bdi>15:00</bdi></span><span className="pill">אירוע <bdi>19:30</bdi></span></div>
      </div>
      <div className="mock-btn">נווט בוויז</div>
      <span className="finger f-waze" />
    </div>
  );
}

function Answer() {
  return (
    <div className="sc-answer">
      <div className="mock glass">
        <span className="small" style={{ color: 'var(--amber)' }}>שיבוץ חדש</span>
        <b>בר מצווה לוי · שישי</b>
        <div className="grid2"><span className="ans yes">מגיע</span><span className="ans">לא יכול</span></div>
      </div>
      <span className="finger f-yes" />
      <span className="toast">✓ ניר קיבל את התשובה</span>
    </div>
  );
}

function Calendar() {
  return (
    <div className="sc-cal">
      <div className="cal glass">
        {Array.from({ length: 21 }, (_, j) => <span key={j} className={j === 11 ? 'day hit' : 'day'}>{j + 8}</span>)}
        <span className="chip-drop">חתונה כהן</span>
      </div>
      <div className="bells"><span>שבוע לפני</span><span>יום לפני</span><span>3 שעות לפני</span></div>
    </div>
  );
}

function Build() {
  return (
    <div className="sc-build">
      <div className="b-cat"><b>הגברה</b><i>4</i></div>
      <div className="b-sub"><b>מיקרופונים</b><i>4</i></div>
      <div className="b-item"><bdi>SM58</bdi><span>4</span><em>+</em></div>
      <div className="b-cat last"><b>תאורה</b></div>
    </div>
  );
}

function Clash() {
  return (
    <div className="sc-clash">
      {['לידור', 'עידן', 'באש', 'נדב', 'אלדד'].map((n, j) => <span key={n} className={`c ${j === 2 ? 'red' : j === 0 || j === 3 ? 'on' : ''}`} style={{ '--j': j }}>{n}</span>)}
      <p className="warn small note">באש כבר משובץ באותן שעות</p>
    </div>
  );
}

function Hours() {
  return (
    <div className="sc-hours glass">
      <b>חתונה בגן אירועים</b>
      <span className="ln"><bdi dir="ltr">7:00-15:00</bdi><i /><span>סה״כ: 8 שעות</span></span>
      <span className="sum"><span className="small muted">סה״כ שעות החודש</span><b className="count" /></span>
    </div>
  );
}

function Go() {
  return <div className="sc-go"><span className="ring" /><span className="ring r2" /><span className="check">✓</span></div>;
}
