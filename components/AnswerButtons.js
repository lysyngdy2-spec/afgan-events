'use client';
import { useState } from 'react';
import { answerAssignment } from '@/app/actions';
import { useBusy } from '@/lib/useBusy';

export default function AnswerButtons({ eventId, status }) {
  const [busy, run] = useBusy();
  const [sending, setSending] = useState(null);
  const [err, setErr] = useState('');
  const answer = (s) => {
    setErr('');
    setSending(s);
    run(async () => {
      const res = await answerAssignment(eventId, s);
      if (res?.error) setErr(res.error);
    }, (message, x) => {
      // Nothing typed here to lose: load the new version right away.
      if (x?.oldVersion) return window.location.reload();
      setErr(message);
    });
  };
  const label = (s, text) => (busy && sending === s ? 'שולח…' : text);
  const problem = err && <p className="warn small" role="alert">{err}</p>;
  const no = <button type="button" className={status === 'confirmed' ? 'answer-undo' : 'act'} disabled={busy} onClick={() => answer('declined')}>{label('declined', status === 'confirmed' ? 'לא אוכל להגיע' : 'לא יכול')}</button>;
  return (
    <>
      <div className="answer">
        <span className={status === 'confirmed' ? 'yes' : undefined}>{status === 'confirmed' ? '✓ אישרת הגעה' : status === 'declined' ? 'אמרת שלא תגיע' : 'מגיע לאירוע?'}</span>
        {status !== 'confirmed' && <button type="button" className="act yes" disabled={busy} onClick={() => answer('confirmed')}>{label('confirmed', status === 'declined' ? 'בעצם מגיע' : 'מאשר')}</button>}
        {status !== 'declined' && no}
      </div>
      {problem}
    </>
  );
}
