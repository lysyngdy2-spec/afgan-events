import Link from 'next/link';
import FreshLink from '@/components/FreshLink';
import HomePiles from '@/components/HomePiles';
import Ico from '@/components/Ico';
import PushToggle from '@/components/PushToggle';
import { hm, dayName, dayCount, initial, wazeUrl } from '@/lib/format';
import { hoursText } from '@/lib/hours';
import { myStatus } from '@/lib/needs';
import { firstName } from '@/lib/names';
import './stack.css';

// The big number: how far away the next event is. Today and tomorrow read as words.
function Countdown({ date }) {
  const n = dayCount(date);
  if (n <= 0) return <p className="big">היום</p>;
  if (n === 1) return <p className="big">מחר</p>;
  return <p className="big"><bdi>{n}</bdi><small>ימים</small></p>;
}

function Crew({ staff }) {
  const crew = staff.filter((s) => s.status !== 'declined');
  if (!crew.length) return <span className="small" style={{ color: 'var(--red-text)' }}>בלי צוות</span>;
  const shown = crew.slice(0, 3);
  return (
    <span className="stack" role="img" aria-label={`צוות: ${crew.map((s) => s.profiles?.name).join(', ')}`}>
      {shown.map((s, i) => <span key={s.user_id} className={`avatar c${i}`} aria-hidden="true">{initial(s.profiles?.name)}</span>)}
      {crew.length > 3 && <span className="avatar more" aria-hidden="true">+{crew.length - 3}</span>}
    </span>
  );
}

// Home: the next event with everything needed to get there, the one big action, and the rest folded.
export default function HomeView({ me, events, hours, now = new Date() }) {
  const who = { canEdit: me.canEdit, userId: me.user.id };
  const mine = me.canEdit ? events : events.filter((e) => myStatus(e, who));
  const next = me.canEdit ? events[0] : mine.find((e) => myStatus(e, who) !== 'declined');
  const name = firstName(me.profile.name);
  const dateLine = now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jerusalem' });
  const team = hours && {
    month: now.toLocaleDateString('he-IL', { month: 'long', year: 'numeric', timeZone: 'Asia/Jerusalem' }),
    total: hoursText(Object.values(hours).reduce((t, h) => t + h.minutes, 0)),
  };

  return (
    <main className="page home">
      <section className="hero" aria-label="האירוע הבא">
        <div className="hero-top">
          <Link href="/me" className="avatar me" aria-label="הפרופיל שלי">{initial(name)}</Link>
          <Link href="/me" className="round" aria-label="חיבור ליומן בטלפון"><Ico name="calendar" w={2} /></Link>
          <img src="/icons/logo-white.png" alt="Afgan Sound & Light" width="44" height="44" />
        </div>

        <div className="hero-copy">
          <p className="hero-label">שלום {name} · {dateLine}</p>
          {next ? (
            <>
              <p className="hero-label">האירוע הבא</p>
              <Countdown date={next.event_date} />
              <h1 className="hero-sub">{next.title}{next.location ? ` · ${next.location}` : ''}</h1>
            </>
          ) : (
            <h1 className="big" style={{ fontSize: 44 }}>אין אירועים קרובים</h1>
          )}
        </div>

        {next && (
          <FreshLink href={`/events/${next.id}`} className="summary" aria-label={`${next.title}: להגיע ב-${hm(next.setup_time || next.start_time)}`}>
            <span className="summary-t">
              <span><span className="k">להגיע ב</span><b className="v"><bdi>{hm(next.setup_time || next.start_time)}</bdi></b></span>
              <span><span className="k">{dayName(next.event_date)}</span><b className="v v2"><bdi>{hm(next.start_time)}–{hm(next.end_time)}</bdi></b></span>
            </span>
            <Crew staff={next.event_staff} />
          </FreshLink>
        )}

        {me.canEdit && <FreshLink className="btn cta-big" href="/events/new" data-cta="primary"><span className="ico"><Ico name="plus" w={2.6} /></span>אירוע חדש</FreshLink>}
        {next && !me.canEdit && next.location && <a className="btn cta-big light" href={wazeUrl(next.location)} target="_blank" rel="noreferrer">נווט בוויז ל{next.location}</a>}

        <PushToggle banner />
      </section>

      <HomePiles me={who} events={mine} later={mine.filter((e) => e !== next)} hours={team} />
    </main>
  );
}
