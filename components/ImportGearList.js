'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { importGearList } from '@/app/gearImportActions';
import { GEAR_TYPES } from '@/lib/setMap';
import { CATS } from '@/lib/gearCats';
import './gear-import.css';

const LONG_SIDE = 2000;
const MAX_TOTAL = 4 * 1024 * 1024;

// Photos are shrunk so a few pages fit in one request but text stays sharp.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, LONG_SIDE / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82));
  return new File([blob], 'page.jpg', { type: 'image/jpeg' });
}

const DocIcon = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M9 12h6M9 16h4" />
  </svg>
);

// A whole gear list at once: upload a PDF or snap the page -> the app reads every line ->
// one look to fix mistakes -> everything goes into the warehouse.
export default function ImportGearList() {
  const [open, setOpen] = useState(false);
  const [last, setLast] = useState('');
  return (
    <>
      <button type="button" className="glass tap row cam-entry" onClick={() => setOpen(true)}>
        <span style={{ textAlign: 'start' }}><b style={{ fontWeight: 600 }}>יש לך רשימת ציוד?</b><br />
          <span className="small muted">{last || 'מעלים PDF או מצלמים את הדף, וכל הפריטים נכנסים בבת אחת'}</span></span>
        <span className="cam-ico" aria-hidden="true"><DocIcon /></span>
      </button>
      {open && createPortal(<Importer onClose={() => setOpen(false)} onDone={(msg) => { setLast(msg); setOpen(false); }} />, document.body)}
    </>
  );
}

function Importer({ onClose, onDone }) {
  const router = useRouter();
  const camera = useRef(null);
  const upload = useRef(null);
  const [stage, setStage] = useState('pick'); // pick | reading | review | saving | done
  const [preview, setPreview] = useState(null); // { url } of the page being read, or { pdf: name }
  const [lines, setLines] = useState([]);
  const [mode, setMode] = useState('set'); // matched items: 'set' = list is the whole stock, 'add' = new arrivals
  const [err, setErr] = useState('');
  const [result, setResult] = useState(null);
  const [pages, setPages] = useState(0);

  useEffect(() => {
    const k = (e) => e.key === 'Escape' && stage !== 'saving' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose, stage]);
  useEffect(() => () => preview?.url && URL.revokeObjectURL(preview.url), [preview]);

  const read = async (fileList) => {
    const picked = [...(fileList || [])].slice(0, 6);
    if (!picked.length) return;
    setErr('');
    const back = lines.length ? 'review' : 'pick';
    try {
      const files = await Promise.all(picked.map((f) => (f.type === 'application/pdf' ? f : shrink(f))));
      const size = files.reduce((s, f) => s + f.size, 0);
      if (size > MAX_TOTAL) throw new Error('הקובץ גדול מדי (עד 4MB). אפשר לצלם את הדפים במקום.');
      setPreview(files[0].type === 'application/pdf' ? { pdf: picked[0].name } : { url: URL.createObjectURL(files[0]) });
      setStage('reading');
      const body = new FormData();
      files.forEach((f) => body.append('file', f));
      const res = await fetch('/api/gear-import', { method: 'POST', body });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'לא הצלחתי לקרוא את הרשימה');
      const got = (j.items || []).map((x, i) => ({ ...x, key: `${Date.now()}-${i}`, on: true }));
      if (!got.length && !lines.length) throw new Error('לא מצאתי ציוד בדף. נסו תמונה חדה יותר, מלמעלה ובאור טוב.');
      setPages((p) => p + files.length);
      setLines((prev) => merge(prev, got));
      navigator.vibrate?.(12);
      setStage('review');
    } catch (e) {
      setErr(e.message || 'משהו השתבש');
      setStage(back);
    }
  };
  const onPick = (e) => { read(e.target.files); e.target.value = ''; };

  const patch = (key, p) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...p } : l)));
  const finalQty = (l) => (l.match && mode === 'add' ? l.match.quantity + l.quantity : l.quantity);
  const chosen = lines.filter((l) => l.on && l.name.trim());
  const nNew = chosen.filter((l) => !l.match).length;
  const nUpd = chosen.filter((l) => l.match && finalQty(l) !== l.match.quantity).length;
  const hasMatch = lines.some((l) => l.match);

  const save = async () => {
    if (!chosen.length) return setErr('לא נבחר אף פריט');
    setStage('saving'); setErr('');
    const res = await importGearList(chosen.map((l) => ({ id: l.match?.id, name: l.name, type: l.type, quantity: finalQty(l) }))).catch((x) => ({ error: x.message }));
    if (res?.error) { setErr(res.error); setStage('review'); return; }
    setResult(res);
    setStage('done');
    router.refresh();
  };

  const summary = result ? [result.added ? `נוספו ${result.added} פריטים חדשים` : null, result.updated ? `עודכנו ${result.updated}` : null].filter(Boolean).join(', ') || 'הכל כבר היה במחסן' : '';
  const inputs = (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={onPick} />
      <input ref={upload} type="file" accept="application/pdf,image/*" multiple hidden onChange={onPick} />
    </>
  );

  return (
    <div className="cam" role="dialog" aria-modal="true" aria-label="ייבוא רשימת ציוד">
      {inputs}
      {stage === 'pick' && (
        <div className="cam-form imp">
          <div className="imp-hero" aria-hidden="true">
            <span className="imp-sheet"><i /><i /><i /><i /><i /></span>
          </div>
          <h2 className="set-title">רשימת ציוד למחסן</h2>
          <p className="muted small">רשימה מודפסת, בכתב יד או קובץ PDF. האפליקציה קוראת כל שורה, שם וכמות, ואתם רק מאשרים.</p>
          <button type="button" className="btn accent full" onClick={() => camera.current?.click()}>צלם את הדף</button>
          <button type="button" className="btn ghost full" onClick={() => upload.current?.click()}>העלה PDF או תמונה</button>
          {err && <p className="warn small" role="alert">{err}</p>}
          <p className="small muted">טיפ: מצלמים מלמעלה, באור טוב, שכל הדף בפריים. דף נוסף מוסיפים במסך הבא.</p>
          <button type="button" className="btn ghost" onClick={onClose}>ביטול</button>
        </div>
      )}

      {stage === 'reading' && (
        <div className="cam-form imp imp-reading" aria-live="polite">
          <div className="imp-scan">
            {preview?.url ? <img src={preview.url} alt="" /> : <span className="imp-pdf"><DocIcon /><span className="small">{preview?.pdf || 'PDF'}</span></span>}
            <span className="imp-beam" aria-hidden="true" />
          </div>
          <h2 className="set-title">קורא את הרשימה…</h2>
          <p className="muted small">מזהה שמות, כמויות ומה כבר יש במחסן. זה לוקח כמה שניות.</p>
        </div>
      )}

      {(stage === 'review' || stage === 'saving') && (
        <div className="imp-review">
          <header className="imp-head">
            <div>
              <h2 className="set-title">מצאתי {lines.length} פריטים</h2>
              <p className="small muted">{pages > 1 ? `מתוך ${pages} עמודים. ` : ''}אפשר לתקן שם או כמות, ולהוריד וי ממה שלא צריך.</p>
            </div>
            <button type="button" className="chip" onClick={() => upload.current?.click()} disabled={stage === 'saving'}>+ עמוד</button>
          </header>
          {hasMatch && (<>
            <p className="small muted imp-mode-q">פריטים שכבר במחסן: הרשימה היא</p>
            <div className="imp-mode" role="radiogroup" aria-label="מה הרשימה הזו">
              <button type="button" role="radio" aria-checked={mode === 'set'} className={`chip ${mode === 'set' ? 'on' : ''}`} onClick={() => setMode('set')}>זה כל מה שיש</button>
              <button type="button" role="radio" aria-checked={mode === 'add'} className={`chip ${mode === 'add' ? 'on' : ''}`} onClick={() => setMode('add')}>ציוד שנוסף עכשיו</button>
            </div>
          </>)}
          <ul className="imp-list">
            {lines.map((l, i) => {
              const q = finalQty(l);
              const down = l.match && q < l.match.quantity;
              return (
                <li key={l.key} className={`imp-line ${l.on ? '' : 'off'}`} style={{ '--i': Math.min(i, 14) }}>
                  <button type="button" className={`imp-tick ${l.on ? 'on' : ''}`} aria-pressed={l.on} aria-label={l.on ? 'לא להכניס' : 'להכניס'} onClick={() => patch(l.key, { on: !l.on })}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
                  </button>
                  <div className="imp-main">
                    {l.match ? (
                      <>
                        <b className="imp-name">{l.name}</b>
                        <span className={`small ${down ? 'warn' : 'muted'}`}>כבר במחסן {l.match.quantity}, אחרי זה יהיו <b>{q}</b></span>
                        {l.written && l.written !== l.name && <span className="small muted imp-written">ברשימה: <bdi>{l.written}</bdi></span>}
                      </>
                    ) : (
                      <>
                        <input className="imp-input" value={l.name} onChange={(e) => patch(l.key, { name: e.target.value })} maxLength={80} aria-label="שם הפריט" />
                        <span className="imp-sub">
                          <span className="imp-new">חדש</span>
                          <select className="imp-type" value={l.type} onChange={(e) => patch(l.key, { type: e.target.value })} aria-label="סוג">
                            {CATS.map((c) => (
                              <optgroup key={c.id} label={c.name}>
                                {c.subs.flatMap((sb) => GEAR_TYPES.filter((t) => t.sub === sb.id).map((t, _, all) => (
                                  <option key={t.id} value={t.id}>{all.length > 1 ? `${sb.name} · ${t.label}` : sb.name}</option>
                                )))}
                              </optgroup>
                            ))}
                          </select>
                        </span>
                      </>
                    )}
                  </div>
                  <span className="stepper imp-step">
                    <button type="button" aria-label="הוסף" onClick={() => patch(l.key, { quantity: Math.min(999, l.quantity + 1) })}>+</button>
                    <b>{l.quantity}</b>
                    <button type="button" aria-label="הפחת" onClick={() => patch(l.key, { quantity: Math.max(1, l.quantity - 1) })}>−</button>
                  </span>
                </li>
              );
            })}
          </ul>
          <footer className="imp-foot">
            {err && <p className="warn small" role="alert">{err}</p>}
            <div className="row" style={{ gap: 10 }}>
              <button type="button" className="btn ghost" onClick={onClose} disabled={stage === 'saving'}>ביטול</button>
              <button type="button" className="btn accent" style={{ flex: 1 }} onClick={save} disabled={stage === 'saving' || !chosen.length}>
                {stage === 'saving' ? 'מכניס למחסן…' : `הכנס למחסן (${chosen.length})`}
              </button>
            </div>
            {chosen.length > 0 && <p className="small muted" style={{ textAlign: 'center' }}>{[nNew ? `${nNew} חדשים` : null, nUpd ? `${nUpd} עדכוני כמות` : null].filter(Boolean).join(' · ') || 'בלי שינוי'}</p>}
          </footer>
        </div>
      )}

      {stage === 'done' && (
        <div className="cam-form imp imp-done" aria-live="polite">
          <span className="imp-check" aria-hidden="true">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>
          </span>
          <h2 className="set-title">המחסן עודכן</h2>
          <p className="muted">{summary}</p>
          <button type="button" className="btn accent full" onClick={() => onDone(summary)}>סגור</button>
        </div>
      )}
    </div>
  );
}

// A second page can repeat items from the first: same warehouse item or same name -> add up.
function merge(prev, got) {
  const out = prev.map((l) => ({ ...l }));
  for (const g of got) {
    const same = out.find((l) => (g.match && l.match?.id === g.match.id) || (!g.match && !l.match && l.name.trim().toLowerCase() === g.name.trim().toLowerCase()));
    if (same) same.quantity = Math.min(999, same.quantity + g.quantity);
    else out.push(g);
  }
  return out;
}
