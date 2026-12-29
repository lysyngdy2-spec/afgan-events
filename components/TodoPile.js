'use client';
import { useState } from 'react';
import AnswerButtons from './AnswerButtons';
import CrewSheet from './CrewSheet';
import EventRow from './EventRow';
import Stack from './Stack';
import { when } from '@/lib/format';

// "Needs attention": every row is solved right here, without opening the event or its form.
export default function TodoPile({ todo, me, state }) {
  const [sheet, setSheet] = useState(null); // { e, who }
  const say = { answer: 'מחכה לתשובה שלך', crew: 'עוד אין צוות' };
  const line = (t) => (t.kind === 'swap' ? `${t.who.name} לא יכול להגיע` : say[t.kind]);
  const first = todo[0];
  return (
    <>
      {first && (
        <Stack id="todo" state={state} title={me.canEdit ? 'דורש טיפול' : 'מחכה לתשובה שלך'} count={todo.length} tone={me.canEdit ? 'red' : 'yellow'}
          sub={first.kind === 'swap' ? `${line(first)}, ${when(first.e.event_date)}` : first.kind === 'crew' ? `${first.e.title}, בלי צוות` : `${first.e.title}, ${when(first.e.event_date)}`}>
          {todo.map((t) => (t.kind === 'answer' ? (
            <div key={t.key} className="r-tall"><EventRow e={t.e} me={me} quiet /><AnswerButtons eventId={t.e.id} status="pending" /></div>
          ) : (
            <div key={t.key} className="r">
              <span className="r-t"><b>{t.e.title}</b><span>{line(t)} · {when(t.e.event_date)}</span></span>
              <button type="button" className="btn" onClick={() => setSheet(t)}>{t.kind === 'swap' ? 'החלף' : 'שבץ'}</button>
            </div>
          )))}
        </Stack>
      )}
      {sheet && <CrewSheet key={sheet.key} e={sheet.e} who={sheet.who} onClose={() => setSheet(null)} />}
    </>
  );
}
