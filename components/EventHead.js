import AnswerButtons from './AnswerButtons';
import EventTimes from './EventTimes';
import Ico from './Ico';
import { dayCount, dayName, shortDate, wazeUrl, when } from '@/lib/format';
import { nextTime } from '@/lib/moment';
import './stack.css';

// The top of an event page: when and what, the hours, and the few things to tap.
// The parts are siblings (no wrapper), so the hours can stay in view for the whole page.
export default function EventHead({ e, status }) {
  const off = e.status === 'cancelled';
  const goes = off && e.cancelled_at && shortDate(new Date(new Date(e.cancelled_at).getTime() + 2 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }));
  const days = dayCount(e.event_date);
  const times = { event_date: e.event_date, setup_time: e.setup_time, start_time: e.start_time, end_time: e.end_time, off };
  return (
    <>
      <section className="next">
        <p className="next-when">{when(e.event_date)}</p>
        <div>
          <h1>{e.title}{off ? ' (בוטל)' : ''}</h1>
          <p className="muted">{dayName(e.event_date)} {shortDate(e.event_date)}{days > 6 ? `, עוד ${days} ימים` : ''}{e.location ? ` · ${e.location}` : ''}</p>
          {goes && <p className="small" style={{ color: 'var(--red-text)' }}>בוטל. יימחק אוטומטית ב־{goes}</p>}
        </div>
      </section>
      <EventTimes e={times} first={off ? -1 : nextTime(e)} />
      {status && !off && days >= 0 && <AnswerButtons eventId={e.id} status={status} />}
      {(e.location || e.contact_phone || e.contact_name) && (
        <div className="acts">
          {e.location && <a className="act" href={wazeUrl(e.location)} target="_blank" rel="noreferrer"><Ico name="waze" size={18} w={2} />נווט בוויז</a>}
          {e.contact_phone && <a className="act" href={`tel:${e.contact_phone}`}><Ico name="phone" size={18} w={2} /><span>חייג{e.contact_name ? ` ל${e.contact_name}` : ' לאיש הקשר'}</span></a>}
          {e.contact_name && !e.contact_phone && <span className="acts-who">איש קשר: {e.contact_name}</span>}
        </div>
      )}
    </>
  );
}
