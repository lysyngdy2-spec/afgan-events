'use client';
import { useEffect, useRef, useState } from 'react';
import { assignCrew, calendarPayload, freeCrew, setGoogleEventId } from '@/app/actions';
import { useBusy } from '@/lib/useBusy';
import { cachedToken, syncEvent } from '@/lib/gcal';
import { firstName } from '@/lib/names';
import { when } from '@/lib/format';
import { say } from './Say';
import './hours.css';

// Pick who works the event, straight from the list. who = the person being replaced, if any.
export default function CrewSheet({ e, who, onClose }) {
  const box = useRef(null);
  const title = useRef(null);
  const [people, setPeople] = useState(null);
  const [picked, setPicked] = useState([]);
  const [err, setErr] = useState('');
  const [busy, run] = useBusy();

  const load = () => {
    setErr('');
    freeCrew(e.id).then((r) => (r.error ? setErr(r.error) : setPeople(r.people)), () => setErr('אין חיבור כרגע. נסה שוב.'));
  };
  useEffect(() => {
    box.current.showModal();
    title.current.focus();
    const was = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    load();
    return () => { document.body.style.overflow = was; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : who ? [id] : [...p, id]));
  const save = () => run(async () => {
    setErr('');
    const r = await assignCrew(e.id, picked, who?.id);
    if (r?.error) return setErr(r.error);
    const names = picked.map((id) => firstName(people.find((p) => p.id === id)?.name));
    say(`${names.join(', ')} בצוות`);
    // The Google Calendar invite follows, when this phone is already connected to it.
    const token = cachedToken();
    if (token) syncEvent(token, e.id, { calendarPayload, setGoogleEventId }).catch(() => {});
    onClose();
  }, setErr);

  return (
    <dialog ref={box} className="hr-dialog" aria-labelledby="crew-title" onClose={onClose} onClick={(x) => { if (x.target === box.current) onClose(); }}>
      <div className="drawer hr-drawer crew-sheet">
        <div className="drawer-grip" aria-hidden="true" />
        <div>
          <h2 id="crew-title" ref={title} tabIndex={-1} className="hr-title">{who ? `מי מחליף את ${who.name}?` : 'מי עובד באירוע?'}</h2>
          <p className="muted">{e.title} · {when(e.event_date)}</p>
        </div>
        {!people && !err && <div className="people" aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} className="person wait" />)}</div>}
        {people?.length === 0 && <p className="muted">כל הצוות כבר משובץ לאירוע.</p>}
        {people?.length > 0 && (
          <div className="people">
            {people.map((p) => (
              <button key={p.id} type="button" className={`person${picked.includes(p.id) ? ' on' : ''}`} aria-pressed={picked.includes(p.id)} onClick={() => toggle(p.id)}>
                {p.name}{p.busy && <span>תפוס: {p.busy}</span>}
              </button>
            ))}
          </div>
        )}
        {err && <p className="small warn" role="alert">{err}</p>}
        {!people && err
          ? <button type="button" className="btn accent full" onClick={load}>נסה שוב</button>
          : <button type="button" className="btn accent full" disabled={!picked.length || busy} onClick={save}>{busy ? 'שומר…' : who ? 'החלף' : 'שבץ'}</button>}
        <button type="button" className="btn ghost" onClick={onClose}>ביטול</button>
      </div>
    </dialog>
  );
}
