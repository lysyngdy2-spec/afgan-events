'use client';
import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { savePreset, deletePreset } from '@/app/actions';
import { useBusy, LEAVING } from '@/lib/useBusy';
import GearPicker from './GearPicker';

const key = (x) => `${x.category}|${x.name}`;

// A saved spec: a name, the same gear list as an event, and (folded) its usual hours and notes.
export default function PresetBuilder({ inventory: initialInventory, preset, then }) {
  const router = useRouter();
  const [inventory, setInventory] = useState(initialInventory);
  // Stable, so the memoised gear list doesn't redraw on every keystroke in the name.
  const onAdded = useCallback((row) => setInventory((inv) => [...inv, row]), []);
  const [name, setName] = useState(preset?.name || '');
  const byKey = useMemo(() => new Map(initialInventory.map((i) => [key(i), i.id])), [initialInventory]);
  const [qty, setQty] = useState(() => Object.fromEntries((preset?.items || []).filter((x) => byKey.has(key(x))).map((x) => [byKey.get(key(x)), x.quantity])));
  // Gear from older specs that is not in the warehouse: kept as is, until it is added here.
  const stocked = useMemo(() => new Set(inventory.map(key)), [inventory]);
  const extra = (preset?.items || []).filter((x) => !stocked.has(key(x)));
  const [times, setTimes] = useState({ setup_time: preset?.setup_time?.slice(0, 5) || '', start_time: preset?.start_time?.slice(0, 5) || '', end_time: preset?.end_time?.slice(0, 5) || '' });
  const [notes, setNotes] = useState(preset?.notes || '');
  const [err, setErr] = useState('');
  const [sure, setSure] = useState(false); // the first tap on delete only asks
  const [saving, run] = useBusy();

  const chosen = inventory.filter((i) => qty[i.id] > 0);
  const mine = chosen.map((i) => ({ category: i.category, name: i.name, quantity: qty[i.id] }));
  const items = [...mine, ...extra];
  const save = () => run(async () => {
    setErr('');
    const res = await savePreset({ id: preset?.id, name, notes, ...times, items });
    if (res.error) return setErr(res.error);
    router.push(then || '/presets');
    router.refresh();
    return LEAVING;
  }, setErr);
  const remove = () => {
    if (!sure) return setSure(true);
    run(async () => {
      const res = await deletePreset(preset.id);
      if (res.error) { setSure(false); return setErr(res.error); }
      router.push('/presets');
      router.refresh();
      return LEAVING;
    }, setErr);
  };

  const more = useMemo(() => {
    const time = (k, label) => <label key={k}>{label}<input type="time" value={times[k]} onChange={(e) => setTimes((t) => ({ ...t, [k]: e.target.value }))} /></label>;
    const said = [['setup_time', 'הקמה'], ['start_time', 'התחלה'], ['end_time', 'פירוק']].filter(([k]) => times[k]);
    return {
      id: 'more', title: 'שעות והערות',
      summary: said.length || notes.trim()
        ? <>{said.map(([k, l], i) => <span key={k}>{i ? ', ' : ''}{l} <bdi>{times[k]}</bdi></span>)}{notes.trim() ? `${said.length ? ', ' : ''}יש הערות` : ''}</>
        : 'לא חובה',
      body: (
        <>
          <div className="grid3">{time('setup_time', 'הקמה')}{time('start_time', 'התחלה')}{time('end_time', 'פירוק')}</div>
          <label>הערות לצוות<textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="למשל: להביא כבלי XLR רזרביים" /></label>
        </>
      ),
    };
  }, [times, notes]);

  return (
    <div className="builder">
      <label className="spec-name">שם המפרט
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="למשל חתונה 300 איש" maxLength={60} autoComplete="off" />
      </label>

      <GearPicker inventory={inventory} qty={qty} setQty={setQty} onAdded={onAdded} extra={more} />
      {extra.length > 0 && <p className="small warn">לא במחסן: {extra.map((m) => `${m.name} ×${m.quantity}`).join(', ')}. נשארים במפרט.</p>}

      {preset && <button type="button" className="btn ghost" disabled={saving} onClick={remove} style={{ background: 'none', color: 'var(--red-text)' }}>{sure ? 'בטוח? נגיעה נוספת מוחקת' : 'מחק מפרט'}</button>}
      <div style={{ height: 80 }} />
      <div className="sticky-bottom glass">
        {err && <p className="warn" role="alert" style={{ paddingBottom: 10, textAlign: 'center' }}>{err}</p>}
        <button type="button" className="btn full accent" disabled={saving} onClick={save}>{saving ? 'שומר…' : 'שמור מפרט'}</button>
      </div>
    </div>
  );
}
