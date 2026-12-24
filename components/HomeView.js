import Link from 'next/link';
import FreshLink from '@/components/FreshLink';
import AnswerButtons from '@/components/AnswerButtons';
import PushToggle from '@/components/PushToggle';
import { hm, shekel, dayName, shortDate, dayCount, initial, wazeUrl } from '@/lib/format';

const Plus = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
const ListIco = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M7 12h10M10 17h4" /></svg>;
const CalIco = () => <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>;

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
    <span className="stack" aria-label={`צוות: ${crew.map((s) => s.profiles?.name).join(', ')}`}>
      {shown.map((s, i) => <span key={s.user_id} className={`avatar c${i}`} aria-hidden="true">{initial(s.profiles?.name)}</span>)}
      {crew.length > 3 && <span className="avatar more" aria-hidden="true">+{crew.length - 3}</span>}
    </span>
  );
}

const statusDot = (e, me) => {
  if (me.canEdit) {
    const crew = e.event_staff.filter((s) => s.status !== 'declined');
    if (!crew.length) return 'var(--red)';
    return crew.some((s) => s.status === 'pending') ? 'var(--amber)' : 'var(--mint)';
  }
  const st = e.event_staff.find((s) => s.user_id === me.user.id)?.status;
  return st === 'confirmed' ? 'var(--mint)' : st === 'pending' ? 'var(--amber)' : '#C9CCC9';
};

export default function HomeView({ me, events, money, now = new Date() }) {
  const mine = me.canEdit ? events : events.filter((e) => e.event_staff.some((s) => s.user_id === me.user.id));
  const myStatus = (e) => e.event_staff.find((s) => s.user_id === me.user.id)?.status;
  const next = me.canEdit ? events[0] : mine.find((e) => myStatus(e) !== 'declined');
  const firstName = me.profile.name.split(' ')[0];
  const dateLine = now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jerusalem' });

  // With many events, one row per problem drowns the screen, so similar problems fold into one
  // row that opens the events list already filtered.
  const alerts = [];
  if (me.canEdit) {
    const noCrew = [], pending = [], declined = [];
    for (const e of events) {
      if (!e.event_staff.some((s) => s.status !== 'declined')) noCrew.push(e);
      for (const s of e.event_staff) {
        if (s.status === 'declined') declined.push({ s, e });
        else if (s.status === 'pending') pending.push({ s, e });
      }
    }
    // Most urgent first: no crew at all, then people who dropped out (each needs a replacement,
    // so the nearest ones stay as their own rows), then unanswered invites.
    if (noCrew.length === 1) {
      const e = noCrew[0];
      alerts.push({ dot: 'var(--red)', who: '!', text: `${e.title} עדיין בלי צוות`, sub: `${dayName(e.event_date)} ${shortDate(e.event_date)}`, href: `/events/${e.id}/edit`, cta: 'שבץ' });
    } else if (noCrew.length > 1) {
      alerts.push({ dot: 'var(--red)', who: noCrew.length, text: `${noCrew.length} אירועים בלי צוות`, sub: `הקרוב: ${noCrew[0].title} · ${shortDate(noCrew[0].event_date)}`, href: '/events?f=nocrew', cta: 'הצג' });
    }
    const declinedRows = declined.length > 3 ? declined.slice(0, 2) : declined;
    for (const { s, e } of declinedRows) alerts.push({ dot: 'var(--red)', who: initial(s.profiles?.name), text: `${s.profiles?.name} לא יכול להגיע`, sub: `${e.title} · ${shortDate(e.event_date)}`, href: `/events/${e.id}/edit`, cta: 'החלף' });
    if (declined.length > declinedRows.length) {
      const more = declined.length - declinedRows.length;
      alerts.push({ dot: 'var(--red)', who: `+${more}`, text: `עוד ${more} לא יכולים להגיע`, sub: 'צריך למצוא מחליפים', href: '/events?f=declined', cta: 'הצג' });
    }
    if (pending.length > 0 && pending.length <= 2) {
      for (const { s, e } of pending) alerts.push({ dot: 'var(--amber)', who: initial(s.profiles?.name), text: `${s.profiles?.name} עוד לא אישר`, sub: `${e.title} · ${shortDate(e.event_date)}`, href: `/events/${e.id}`, cta: 'פתח' });
    } else if (pending.length > 2) {
      const names = [...new Set(pending.map(({ s }) => s.profiles?.name?.split(' ')[0]).filter(Boolean))];
      alerts.push({ dot: 'var(--amber)', who: pending.length, text: `${pending.length} שיבוצים עוד לא אושרו`, sub: names.slice(0, 3).join(', ') + (names.length > 3 ? ` ועוד ${names.length - 3}` : ''), href: '/events?f=pending', cta: 'הצג' });
    }
  }
  const pendingMine = me.canEdit ? [] : mine.filter((e) => myStatus(e) === 'pending');
  const others = mine.filter((e) => e !== next);
  const rest = others.slice(0, 6);

  return (
    <main className="page home">
      <section className="hero" aria-label="האירוע הבא">
        <div className="hero-top">
          <span className="avatar me" aria-hidden="true">{initial(firstName)}</span>
          <img src="/icons/logo-white.png" alt="Afgan Sound & Light" width="44" height="44" />
        </div>

        <div className="hero-copy">
          <p className="hero-label">שלום {firstName} · {dateLine}</p>
          {next ? (
            <>
              <p className="hero-label" style={{ marginTop: 10 }}>האירוע הבא</p>
              <Countdown date={next.event_date} />
              <h1 className="hero-sub">{next.title}{next.location ? ` · ${next.location}` : ''}</h1>
            </>
          ) : (
            <h1 className="big" style={{ fontSize: 44 }}>אין אירועים קרובים</h1>
          )}
        </div>

        {me.canEdit && <FreshLink className="btn cta-big" href="/events/new" data-cta="primary"><span className="ico"><Plus /></span>אירוע חדש</FreshLink>}
        {next && !me.canEdit && next.location && <a className="btn cta-big light" href={wazeUrl(next.location)} target="_blank" rel="noreferrer">נווט בוויז ל{next.location}</a>}

        {next && (
          <FreshLink href={`/events/${next.id}`} className="summary" aria-label={`${next.title}: להגיע ב-${hm(next.setup_time || next.start_time)}`}>
            <span style={{ display: 'flex', gap: 22 }}>
              <span><span className="k">להגיע ב</span><br /><b className="v"><bdi>{hm(next.setup_time || next.start_time)}</bdi></b></span>
              <span><span className="k">{dayName(next.event_date)}</span><br /><b className="v r"><bdi>{hm(next.start_time)}–{hm(next.end_time)}</bdi></b></span>
            </span>
            <Crew staff={next.event_staff} />
          </FreshLink>
        )}

        {pendingMine.map((e) => (
          <div key={e.id} className="glass-amber card">
            <p className="small" style={{ color: 'var(--amber)', fontWeight: 500 }}>שובצת לאירוע חדש</p>
            <FreshLink href={`/events/${e.id}`} style={{ color: 'var(--text)', fontSize: 17, fontWeight: 500 }}>
              {e.title} · {dayName(e.event_date)} {shortDate(e.event_date)} · הקמה <bdi>{hm(e.setup_time || e.start_time)}</bdi>
            </FreshLink>
            <AnswerButtons eventId={e.id} status="pending" />
          </div>
        ))}

        <PushToggle banner />
      </section>

      <section className="sheet" aria-label="הלו״ז">
        <div className="handle" aria-hidden="true" />
        <div className="sheet-head">
          <Link href="/events" className="icon-btn" aria-label="כל האירועים"><ListIco /></Link>
          <h2>הלו״ז</h2>
          <Link href="/me" className="icon-btn" aria-label="חיבור ליומן בטלפון"><CalIco /></Link>
        </div>

        {money && (
          <>
            <h3>החודש</h3>
            <Link href="/money" className="stats" aria-label="לכל הכספים">
              <div><p>נכנס</p><b><bdi>{shekel(money.income)}</bdi></b></div>
              <div><p>פתוח לגבייה</p><b><bdi>{shekel(money.open)}</bdi></b></div>
              <div><p>רווח</p><b style={{ color: money.profit >= 0 ? 'var(--ink-pos)' : 'var(--ink-neg)' }}><bdi>{shekel(money.profit)}</bdi></b></div>
            </Link>
          </>
        )}

        {alerts.length > 0 && (
          <>
            <h3>דורש טיפול</h3>
            {alerts.map((a, i) => (
              <div key={i} className="srow">
                <span className="avatar" aria-hidden="true">{a.who}<span className="st" style={{ background: a.dot }} /></span>
                <span className="t"><b>{a.text}</b><span>{a.sub}</span></span>
                <Link href={a.href} className="cta">{a.cta}</Link>
              </div>
            ))}
          </>
        )}

        <h3>בהמשך</h3>
        {rest.length === 0 && <p className="empty">אין עוד אירועים בלו״ז.</p>}
        {rest.map((e) => {
          const st = myStatus(e);
          return (
            <Link key={e.id} href={`/events/${e.id}`} className="srow">
              <span className="avatar" aria-hidden="true">{Number(e.event_date.slice(8))}<span className="st" style={{ background: statusDot(e, me) }} /></span>
              <span className="t"><b>{e.title}</b><span>{dayName(e.event_date)} {shortDate(e.event_date)}{e.location ? ` · ${e.location}` : ''}</span></span>
              <span className="end" style={{ color: !me.canEdit && st === 'confirmed' ? 'var(--ink-pos)' : undefined }}>
                {!me.canEdit && st === 'confirmed' ? 'אישרת' : <bdi>{hm(e.setup_time || e.start_time)}</bdi>}
              </span>
            </Link>
          );
        })}
        {others.length > rest.length && (
          <Link href="/events" className="srow more-row">
            <span className="t"><b>לכל האירועים</b><span>עוד {others.length - rest.length} בהמשך</span></span>
            <span className="end" aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m15 6-6 6 6 6" /></svg></span>
          </Link>
        )}
      </section>
    </main>
  );
}
