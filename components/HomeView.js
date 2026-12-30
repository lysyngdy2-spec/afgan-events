import Link from 'next/link';
import FreshLink from '@/components/FreshLink';
import HomePiles from '@/components/HomePiles';
import Ico from '@/components/Ico';
import PushToggle from '@/components/PushToggle';
import { hm, dayName, dayCount, initial, shortDate, wazeUrl } from '@/lib/format';
import { hoursText } from '@/lib/hours';
import { myStatus } from '@/lib/needs';
import { firstName } from '@/lib/names';
import './stack.css';

// How far away the next event is, read as a sentence with its heading: "האירוע הקרוב, בעוד 13 ימים".
function Countdown({ date }) {
  const n = dayCount(date);
  if (n <= 0) return <span className="big">היום</span>;
  if (n === 1) return <span className="big">מחר</span>;
  if (n === 2) return <span className="big"><small>בעוד</small>יומיים</span>;
  return <span className="big"><small>בעוד</small><bdi>{n}</bdi><small>ימים</small></span>;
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
      <section className="hero" aria-label="האירוע הקרוב">
        <div className="hero-top">
          <Link href="/me" className="avatar me" aria-label="הפרופיל שלי">{initial(name)}</Link>
          <Link href="/me" className="round" aria-label="חיבור ליומן בטלפון"><Ico name="calendar" w={2} /></Link>
          <img src="/icons/logo-white.png" alt="Afgan Sound & Light" width="44" height="44" />
        </div>

        <p className="hero-label">שלום {name} · {dateLine}</p>

        {/* One coloured block holds everything about the next event, so it can't be read as part of the lists below. */}
        {next ? (
          <FreshLink href={`/events/${next.id}`} className="next-event">
            <h1>האירוע הקרוב<Ico name="go" size={18} /></h1>
            <Countdown date={next.event_date} />
            <span className="next-what">
              <b>{next.title}</b>
              <span>{dayName(next.event_date)} {shortDate(next.event_date)}{next.location ? ` · ${next.location}` : ''}</span>
            </span>
            <span className="summary">
              <span className="summary-t">
                <span><span className="k">להגיע ב</span><b className="v"><bdi>{hm(next.setup_time || next.start_time)}</bdi></b></span>
                <span><span className="k">האירוע</span><b className="v v2"><bdi>{hm(next.start_time)}–{hm(next.end_time)}</bdi></b></span>
              </span>
              <Crew staff={next.event_staff} />
            </span>
          </FreshLink>
        ) : <h1 className="big" style={{ fontSize: 44 }}>אין אירועים קרובים</h1>}

        {me.canEdit && <FreshLink className="btn cta-big" href="/events/new" data-cta="primary"><span className="ico"><Ico name="plus" w={2.6} /></span>אירוע חדש</FreshLink>}
        {next && !me.canEdit && next.location && <a className="btn cta-big light" href={wazeUrl(next.location)} target="_blank" rel="noreferrer">נווט בוויז ל{next.location}</a>}

        <PushToggle banner />
      </section>

      <HomePiles me={who} events={mine} later={mine.filter((e) => e !== next)} hours={team} />
    </main>
  );
}
