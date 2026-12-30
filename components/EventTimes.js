'use client';
import { useEffect, useState } from 'react';
import { nextTime, timesOf } from '@/lib/moment';

// The event's hours on a strip of glass, like the tab bar. It stays at the top while the rest of the
// page slides under it, and the lens sits on the time that comes next. first = the server's answer,
// so the first paint matches; from there the phone's own clock moves it.
export default function EventTimes({ e, first }) {
  const [next, setNext] = useState(first);
  useEffect(() => {
    const read = () => setNext(e.off ? -1 : nextTime(e));
    read();
    const t = setInterval(read, 30000);
    document.addEventListener('visibilitychange', read);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', read); };
  }, [e.event_date, e.setup_time, e.start_time, e.end_time, e.off]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <dl className="hours-glass">
      {next >= 0 && <span className="hours-lens" style={{ transform: `translateX(${next * -100}%)` }} aria-hidden="true" />}
      {timesOf(e).map((t, i) => (
        <div key={t.label} className={i === next ? 'on' : undefined}><dt>{t.label}</dt><dd><bdi>{t.time || 'אין'}</bdi></dd></div>
      ))}
    </dl>
  );
}
