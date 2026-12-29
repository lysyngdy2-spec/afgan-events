'use client';
import { useEffect, useRef, useState } from 'react';
import { SPEC_ACCEPT } from '@/lib/eventSpec';
import { cleanSpec, lineDir } from '@/lib/specText';

// The storage client loads only once a file is picked.
const files = () => import('@/lib/specFile');
const dropSpec = (path) => files().then((m) => m.dropSpec(path)).catch(() => {});

// "מפרט" in the event form, for a spec that belongs to the event and not to the warehouse:
// pasted text, a file, or both. Whatever isn't in use is one small button, so an event without
// a spec shows just that row.
// spec = { body, file_path, file_name }. gear / onGear: the warehouse gear list, shown by the form itself.
export default function EventSpec({ spec, setSpec, file, textFirst, gear, onGear, onBusy }) {
  const [text, setText] = useState(textFirst || !!spec.body);
  const [uploading, setUploading] = useState('');
  const [err, setErr] = useState('');
  const area = useRef(null);
  const input = useRef(null);
  const saved = useRef(spec.file_path); // already on the event (or on the one it was copied from)
  const job = useRef(0);

  const add = async (f) => {
    if (!f) return;
    const mine = ++job.current;
    setErr(''); setUploading(f.name || 'קובץ'); onBusy(true);
    try {
      const up = await (await files()).uploadSpec(f);
      if (mine !== job.current) return dropSpec(up.file_path);
      setSpec((s) => ({ ...s, ...up }));
    } catch (x) {
      if (mine === job.current) setErr(x.message);
    } finally {
      if (mine === job.current) { setUploading(''); onBusy(false); }
    }
  };
  const removeFile = () => {
    job.current++; setUploading(''); onBusy(false);
    if (spec.file_path && spec.file_path !== saved.current) dropSpec(spec.file_path);
    setSpec((s) => ({ ...s, file_path: null, file_name: null }));
  };
  // Picked on the screen before this one.
  const given = useRef(file);
  useEffect(() => { if (given.current) { add(given.current); given.current = null; } }, []); // eslint-disable-line

  const paste = async () => {
    let t = '';
    try { t = await navigator.clipboard.readText(); } catch { /* not allowed: the keyboard's own paste still works */ }
    const c = cleanSpec(t);
    if (c) setSpec((s) => ({ ...s, body: s.body?.trim() ? `${s.body.trimEnd()}\n${c}` : c }));
    else area.current?.focus();
  };
  // The phone's own paste: the same clean-up, at the cursor.
  const onPaste = (e) => {
    const t = e.clipboardData?.getData('text/plain') || '';
    if (!t.includes('\n')) return;
    e.preventDefault();
    const { selectionStart: a, selectionEnd: b, value } = e.target;
    setSpec((s) => ({ ...s, body: value.slice(0, a) + cleanSpec(t) + value.slice(b) }));
  };

  const hasFile = !!spec.file_path || !!uploading;
  return (
    <section className="glass card" id="spec">
      <div className="row"><h2 style={{ fontSize: 16 }}>מפרט</h2><span className="small muted">לא חובה</span></div>

      {text && (
        <div className="spec-paste">
          <textarea ref={area} aria-label="טקסט המפרט" dir={lineDir(spec.body)} rows={8} maxLength={20000} onPaste={onPaste} value={spec.body || ''}
            onChange={(e) => setSpec((s) => ({ ...s, body: e.target.value }))}
            placeholder={'הדבק או כתוב כאן את המפרט, למשל:\n2 רמקולים + סאב\n4 מיקרופונים אלחוטיים\nתאורה לבמה'} />
          <div className="row">
            <button type="button" className="btn ghost" style={{ height: 44 }} onClick={paste}>הדבק</button>
            <button type="button" className="linkish" onClick={() => { setText(false); setSpec((s) => ({ ...s, body: '' })); }}>הסר טקסט</button>
          </div>
        </div>
      )}

      {hasFile && (
        <div className="spec-file" role="status">
          {uploading ? <span className="spin" aria-hidden /> : <FileIcon />}
          <span className="nm"><bdi>{uploading || spec.file_name || 'קובץ מפרט'}</bdi><span className="small muted">{uploading ? 'מעלה…' : 'מצורף לאירוע'}</span></span>
          <button type="button" className="linkish" onClick={removeFile}>הסר</button>
        </div>
      )}
      {err && <p className="small warn" role="alert">{err}</p>}

      {(!text || !hasFile || !gear) && (
        <div className="spec-add">
          {!text && <button type="button" className="chip" onClick={() => setText(true)}>+ הדבקת טקסט</button>}
          {!hasFile && <button type="button" className="chip" onClick={() => input.current?.click()}>+ PDF או תמונה</button>}
          {!gear && <button type="button" className="chip" onClick={onGear}>+ ציוד מהמחסן</button>}
        </div>
      )}
      <input ref={input} type="file" accept={SPEC_ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; add(f); }} />
    </section>
  );
}

const FileIcon = () => (
  <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
);
