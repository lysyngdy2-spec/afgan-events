'use client';
import { useState } from 'react';
import dynamic from 'next/dynamic';
import CrewSheet from './CrewSheet';
import Ico from './Ico';
import LoadChecklist from './LoadChecklist';
import SpecText from './SpecText';
import Stack, { useOpen } from './Stack';
import { firstName } from '@/lib/names';
import { hm, shekel } from '@/lib/format';

const EventSetupFigure = dynamic(() => import('./EventSetupFigure'), { ssr: false, loading: () => <p className="r-text muted">טוען…</p> });
const SAID = { confirmed: ['אישר', 'g'], pending: ['עוד לא ענה', 'y'], declined: ['לא יכול', ''] };
const PAID = { unpaid: ['לא שולם', ''], deposit: ['מקדמה', 'y'], paid: ['שולם', 'g'] };
const pdf = <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>;

// Everything about one event below its head: each subject is one pile, one open at a time.
// Plain data in, so the page stays a server page. fin is only ever sent to the admin.
export default function EventSections({ e, me, gear, stage, vendors, spec, file, fin, canStaff, canTick }) {
  const state = useOpen(`event-${e.id}`);
  const [sheet, setSheet] = useState(null);
  const staff = e.event_staff;
  const out = staff.filter((s) => s.status === 'declined');
  const waiting = staff.filter((s) => s.status === 'pending');
  const nameOf = (s) => firstName(s.profiles?.name);

  return (
    <div className="piles">
      <Stack id="crew" state={state} title="צוות" count={staff.length} tone={me.canEdit && (out.length || !staff.length) ? 'red' : ''}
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

      {spec && (
        <Stack id="spec" state={state} title="מפרט" sub={spec.file_path ? spec.file_name || 'קובץ מפרט' : 'מה צריך באירוע'}>
          {spec.file_path && (file
            ? <a key="file" className="r spec-link" href={file} target="_blank" rel="noreferrer">{pdf}<span className="r-t"><b><bdi>{spec.file_name || 'קובץ מפרט'}</bdi></b></span><span className="r-tag y">פתח</span></a>
            : <p key="file" className="r-text warn">הקובץ {spec.file_name} לא נטען. רענן ונסה שוב.</p>)}
          {spec.body && <div key="text" className="r-text"><SpecText text={spec.body} /></div>}
        </Stack>
      )}

      {stage.length > 0 && (
        <Stack id="stage" state={state} title="איך זה נראה" sub="ציור של הבמה">
          <div className="r-stage">{state[0] === 'stage' && <EventSetupFigure items={stage} />}</div>
        </Stack>
      )}

      {vendors?.length > 0 && (
        <Stack id="vendors" state={state} title="ספקים" count={vendors.length} sub={vendors.map((v) => v.type).join(', ')}>
          {vendors.map((v, i) => <div key={i} className="r"><span className="r-t"><b>{v.name}</b><span>{v.type}</span></span>{v.arrival_time && <bdi className="r-sum">{hm(v.arrival_time)}</bdi>}</div>)}
        </Stack>
      )}

      {e.notes && <Stack id="notes" state={state} title="הערות" sub={e.notes}><p className="r-text" style={{ whiteSpace: 'pre-line' }}>{e.notes}</p></Stack>}

      {fin && (
        <Stack id="money" state={state} title="כסף" sub="רק אתה רואה">
          <div className="r"><span className="r-t"><b>סכום לגבייה</b></span><bdi className="r-sum">{shekel(fin.price)}</bdi></div>
          <div className="r"><span className="r-t"><b>תשלום</b></span><span className={`r-tag ${PAID[fin.payment_status][1]}`}>{PAID[fin.payment_status][0]}</span></div>
          {fin.client_name && <div className="r"><span className="r-t"><b>{fin.client_name}</b><span>לקוח</span></span>{fin.client_phone && <a className="btn ghost" href={`tel:${fin.client_phone}`} aria-label={`התקשר ל${fin.client_name}`}>חייג</a>}</div>}
        </Stack>
      )}
      {sheet && <CrewSheet key={sheet.who?.id || 'add'} e={e} who={sheet.who} onClose={() => setSheet(null)} />}
    </div>
  );
}
