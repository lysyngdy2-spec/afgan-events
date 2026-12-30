'use client';
import { useState } from 'react';
import CrewSheet from './CrewSheet';
import Ico from './Ico';
import LoadChecklist from './LoadChecklist';
import SpecText from './SpecText';
import Stack, { useOpen } from './Stack';
import { firstName } from '@/lib/names';
import { hm } from '@/lib/format';
import { CATS, CAT_OF, sectionOf } from '@/lib/gearCats';

const SAID = { confirmed: ['אישר', 'g'], pending: ['עוד לא ענה', 'y'], declined: ['לא יכול', ''] };
const pdf = <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>;

// Everything about one event below its head: each subject is one pile, one open at a time.
// Plain data in, so the page stays a server page. The spec is whatever the event has of it: a file,
// text, and the gear picked from the warehouse, as a list to read (the gear pile is for loading).
export default function EventSections({ e, me, gear, vendors, spec, file, canStaff, canTick }) {
  const state = useOpen(`event-${e.id}`);
  const [sheet, setSheet] = useState(null);
  const staff = e.event_staff;
  const out = staff.filter((s) => s.status === 'declined');
  const waiting = staff.filter((s) => s.status === 'pending');
  const parts = CATS.map((c) => ({ ...c, list: gear.filter((x) => CAT_OF(sectionOf(x)) === c.id) })).filter((c) => c.list.length);
  const nameOf = (s) => firstName(s.profiles?.name);

  return (
    <div className="piles">
      <Stack id="crew" state={state} title="צוות" count={staff.length} tone={canStaff && (out.length || !staff.length) ? 'red' : ''}
        sub={!staff.length ? 'עוד לא שובץ אף אחד' : out.length ? `${nameOf(out[0])} לא יכול להגיע` : waiting.length === 1 ? `${nameOf(waiting[0])} עוד לא ענה` : waiting.length ? `${waiting.length} עוד לא ענו` : 'כולם אישרו'}>
        {staff.map((s) => (
          <div key={s.user_id} className="r">
            <span className="r-t"><b>{s.profiles?.name}{s.user_id === me.userId ? ' (אתה)' : ''}</b><span className={`r-tag ${SAID[s.status][1]}`}>{SAID[s.status][0]}</span></span>
            {s.status === 'declined' && canStaff
              ? <button type="button" className="btn" onClick={() => setSheet({ who: { id: s.user_id, name: nameOf(s) } })}>החלף</button>
              : s.profiles?.phone && s.user_id !== me.userId && <a className="btn ghost" href={`tel:${s.profiles.phone}`} aria-label={`התקשר ל${s.profiles.name}`}>חייג</a>}
          </div>
        ))}
        {canStaff && <button key="add" type="button" className="r r-add" onClick={() => setSheet({})}><Ico name="plus" />הוסף לצוות</button>}
        {!canStaff && !staff.length && <p key="none" className="r-text muted">עוד לא שובץ אף אחד.</p>}
      </Stack>

      {gear.length > 0 && <LoadChecklist eventId={e.id} eventDate={e.event_date} items={gear} canTick={canTick} pile={state} />}

      {(spec || gear.length > 0) && (
        <Stack id="spec" state={state} title="מפרט" sub={spec?.file_path ? spec.file_name || 'קובץ מפרט' : spec?.body ? 'מה צריך באירוע' : parts.map((c) => c.name).join(', ')}>
          {spec?.file_path && (file
            ? <a key="file" className="r spec-link" href={file} target="_blank" rel="noreferrer">{pdf}<span className="r-t"><b><bdi>{spec.file_name || 'קובץ מפרט'}</bdi></b></span><span className="r-tag y">פתח</span></a>
            : <p key="file" className="r-text warn">הקובץ {spec.file_name} לא נטען. רענן ונסה שוב.</p>)}
          {spec?.body && <div key="text" className="r-text"><SpecText text={spec.body} /></div>}
          {parts.map((c) => (
            <div key={c.id} className="r-text">
              <h3 className="spec-cat">{c.name}</h3>
              <ul className="spec-gear">{c.list.map((x) => <li key={x.id}><bdi>{x.name}</bdi>{x.quantity > 1 && <bdi className="n">×{x.quantity}</bdi>}</li>)}</ul>
            </div>
          ))}
        </Stack>
      )}

      {vendors?.length > 0 && (
        <Stack id="vendors" state={state} title="ספקים" count={vendors.length} sub={vendors.map((v) => v.type).join(', ')}>
          {vendors.map((v, i) => <div key={i} className="r"><span className="r-t"><b>{v.name}</b><span>{v.type}</span></span>{v.arrival_time && <bdi className="r-sum">{hm(v.arrival_time)}</bdi>}</div>)}
        </Stack>
      )}

      {e.notes && <Stack id="notes" state={state} title="הערות" sub={e.notes}><p className="r-text" style={{ whiteSpace: 'pre-line' }}>{e.notes}</p></Stack>}

      {sheet && <CrewSheet key={sheet.who?.id || 'add'} e={e} who={sheet.who} onClose={() => setSheet(null)} />}
    </div>
  );
}
