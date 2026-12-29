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
  if (status === 'confirmed') return (
    <>
      <span className="small" style={{ color: 'var(--green)' }}>אישרת · <button disabled={busy} onClick={() => answer('declined')} style={{ background: 'none', border: 0, color: 'var(--muted)', font: 'inherit', textDecoration: 'underline', cursor: 'pointer', padding: 8, minHeight: 44 }}>{label('declined', 'לא אוכל להגיע')}</button></span>
      {problem}
    </>
  );
  return (
    <>
      <div className="grid2">
        <button className="btn light" disabled={busy} onClick={() => answer('confirmed')}>{label('confirmed', 'מאשר')}</button>
        <button className="btn ghost" disabled={busy} onClick={() => answer('declined')}>{label('declined', status === 'declined' ? 'סירבת' : 'לא יכול')}</button>
      </div>
      {problem}
    </>
  );
}
