'use client';
import { useMemo, useRef, useState } from 'react';
import { parseGearLines } from '@/lib/specParse';
import { analyze, allocate, summarize } from '@/lib/gearMatch';

// "הוספה לפי מפרט לקוח": the client's rider (PDF, photo or pasted text) -> what we have,
// what we swap and why, what's missing. Confirm hands the gear to the event form.
export default function RiderImport({ inventory, onDone, onBack }) {
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(null);
  const [err, setErr] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [choice, setChoice] = useState({});
  const [showNoise, setShowNoise] = useState(false);
  const fileRef = useRef(null);
  const camRef = useRef(null);

  const check = async (t) => {
    setErr('');
    const lines = parseGearLines(t);
    if (!lines.length) return setErr('לא מצאתי שורות ציוד בטקסט.');
    const { default: catalog } = await import('@/lib/catalog.json');
    setChoice({});
    setAnalysis(analyze(lines, inventory, catalog));
    window.scrollTo({ top: 0 });
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErr(''); setSource(file.name || 'צילום'); setBusy({ step: 'start' });
    try {
      const { readSpecFile } = await import('@/lib/specReader');
      const t = await readSpecFile(file, setBusy);
      setText(t);
      if (!t.trim()) setErr('לא הצלחתי לקרוא טקסט מהקובץ. נסו צילום חד יותר, או הדביקו את הטקסט.');
      else await check(t);
    } catch (x) {
      setErr(x?.message?.length > 8 ? x.message : 'לא הצלחתי לקרוא את הקובץ. בדקו חיבור לאינטרנט, או הדביקו את הטקסט.');
    } finally { setBusy(null); }
  };

  const results = useMemo(() => analysis && allocate(analysis, inventory, choice), [analysis, inventory, choice]);
  const known = results?.filter((r) => r.kind || r.exact || r.line.explicit) || [];
  const noise = results?.filter((r) => !(r.kind || r.exact || r.line.explicit)) || [];
  const groups = [
    { key: 'ok', title: 'נמצא במחסן', tone: 'ok', rows: known.filter((r) => r.status === 'ok') },
    { key: 'sub', title: 'הוחלף בחלופה', tone: 'sub', rows: known.filter((r) => r.status === 'sub' || r.status === 'partial') },
    { key: 'none', title: 'אין במחסן', tone: 'none', rows: known.filter((r) => r.status === 'none') },
    { key: 'skipped', title: 'הוצאת מהרשימה', tone: 'skip', rows: known.filter((r) => r.status === 'skipped') },
  ];
  const sum = results && summarize(known);
  const units = sum?.items.reduce((t, i) => t + i.quantity, 0) || 0;

  const finish = () => onDone({
    id: `rider-${Date.now()}`,
    name: source ? `מפרט לקוח (${source})` : 'מפרט לקוח',
    items: [...sum.items, ...sum.missing],
    notes: sum.notes.length ? `לפי מפרט הלקוח:\n${sum.notes.join('\n')}` : '',
  });

  if (results) return (
    <div className="enter rider" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="row">
        <button type="button" className="chip" onClick={() => setAnalysis(null)}>→ עריכת הטקסט</button>
        {source && <span className="small muted" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{source}</span>}
      </div>
      <div className="rider-tally" role="status">
        <span className="t-ok"><b>{groups[0].rows.length}</b> נמצאו</span>
        <span className="t-sub"><b>{groups[1].rows.length}</b> חלופות</span>
        <span className="t-none"><b>{groups[2].rows.length}</b> חסרים</span>
      </div>
      <p className="small muted">החלפנו רק בציוד מאותו סוג. אפשר לבחור חלופה אחרת או להוציא שורה. התאריך עוד לא ידוע, אז אחרי שתבחרו תאריך הטופס יגיד אם משהו תפוס באירוע אחר.</p>

      {groups.filter((g) => g.rows.length).map((g) => (
        <section key={g.key} className={`glass rider-group ${g.tone}`}>
          <h2>{g.title}</h2>
          {g.rows.map((r) => <Row key={r.idx} r={r} inventory={inventory} choice={choice} setChoice={setChoice} />)}
        </section>
      ))}

      {noise.length > 0 && (
        <div className="small muted">
          <button type="button" className="linkish" onClick={() => setShowNoise((v) => !v)}>{noise.length} שורות לא נראו כמו ציוד ודולגו {showNoise ? '▴' : '▾'}</button>
          {showNoise && <ul className="rider-noise">{noise.map((r) => <li key={r.idx}><bdi>{r.line.raw}</bdi></li>)}</ul>}
        </div>
      )}

      <div style={{ height: 80 }} />
      <div className="sticky-bottom glass">
        <button type="button" className="btn accent full" disabled={!sum.items.length && !sum.missing.length} onClick={finish}>
          הוסף לאירוע · {units} יח׳
        </button>
      </div>
    </div>
  );

  const label = busy && ({
    start: 'פותח את הקובץ…', pdf: `קורא את ה-PDF${busy.pages > 1 ? ` · עמוד ${busy.page} מתוך ${busy.pages}` : ''}…`,
    ai: 'קורא את המפרט…', render: 'מכין את העמודים…',
    ocr: `מזהה טקסט מהתמונה${busy.pages > 1 ? ` · עמוד ${busy.page} מתוך ${busy.pages}` : ''}${busy.progress ? ` · ${Math.round(busy.progress * 100)}%` : '…'}`,
  }[busy.step] || 'עובד…');

  return (
    <div className="enter" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="row">
        <button type="button" className="chip" onClick={onBack}>→ חזרה</button>
        <span />
      </div>
      <div>
        <h2 className="display" style={{ fontSize: 22 }}>הוספה לפי מפרט לקוח</h2>
        <p className="muted" style={{ marginTop: 6 }}>מעלים את המפרט שהלקוח שלח. בודקים מול המחסן, מוסיפים את מה שיש, ומציעים חלופה למה שאין.</p>
      </div>
      <div className="grid2">
        <button type="button" className="glass rider-pick" disabled={!!busy} onClick={() => fileRef.current?.click()}>
          <DocIcon /><b>העלאת קובץ</b><span className="small muted">PDF או תמונה</span>
        </button>
        <button type="button" className="glass rider-pick" disabled={!!busy} onClick={() => camRef.current?.click()}>
          <CamIcon /><b>צילום דף</b><span className="small muted">מפרט מודפס</span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="application/pdf,image/*,.txt" hidden onChange={onFile} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
      {busy && <p className="glass rider-busy" role="status"><span className="spin" aria-hidden />{label}</p>}
      <label>או הדבקת טקסט (למשל ממייל או וואטסאפ)
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} dir="auto"
          placeholder={'2x Shure SM58\n4 מיקרופונים אלחוטיים\nמיקסר X32 או שווה ערך\nזוג סאבים 18"'} />
      </label>
      {err && <p className="small warn" role="alert">{err}</p>}
      <button type="button" className="btn full" disabled={!!busy || !text.trim()} onClick={() => check(text)}>בדוק מול המחסן</button>
    </div>
  );
}

function Row({ r, inventory, choice, setChoice }) {
  const swap = r.status !== 'ok' || choice[r.idx];
  const options = [r.exact, ...r.candidates].filter(Boolean);
  const current = choice[r.idx] || (r.picks.length === 1 ? r.picks[0].item.id : '');
  return (
    <div className="rider-row">
      <div className="rider-ask">
        <span className="qty">{r.line.qty}×</span>
        <bdi>{r.line.text}</bdi>
        {r.status !== 'skipped' && <button type="button" className="x" aria-label="הוצא מהרשימה" onClick={() => setChoice((c) => ({ ...c, [r.idx]: 'none' }))}>✕</button>}
        {r.status === 'skipped' && <button type="button" className="linkish" onClick={() => setChoice(({ [r.idx]: _, ...c }) => c)}>החזר</button>}
      </div>
      {r.picks.length > 0 && (
        <div className="rider-got">
          {r.picks.map((p) => <span key={p.item.id} className={p.sub ? 'is-sub' : ''}>{p.sub ? '⇄ ' : '✓ '}<bdi>{p.item.name}</bdi> ×{p.qty}</span>)}
          {r.missing > 0 && <span className="is-miss">חסרים {r.missing}</span>}
        </div>
      )}
      {r.reason && <p className="small muted">{r.reason}</p>}
      {swap && r.status !== 'skipped' && options.length > 0 && (
        <select aria-label="בחירת חלופה" value={current} onChange={(e) => setChoice((c) => {
          const { [r.idx]: _, ...rest } = c;
          return e.target.value ? { ...rest, [r.idx]: e.target.value } : rest;
        })}>
          <option value="">{r.picks.length > 1 ? 'חלוקה אוטומטית' : 'בחירה אוטומטית'}</option>
          {options.map((i) => <option key={i.id} value={i.id}>{i.name} · {i.quantity} במחסן</option>)}
        </select>
      )}
    </div>
  );
}

const DocIcon = () => (
  <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
);
const CamIcon = () => (
  <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
);
