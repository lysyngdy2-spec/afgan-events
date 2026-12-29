import Link from 'next/link';
import { redirect } from 'next/navigation';
import PresetCard from '@/components/PresetCard';
import { getMe, getClient } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Presets() {
  const supabase = await getClient();
  const [me, { data: presets, error }, { data: rows, error: rowsError }] = await Promise.all([
    getMe(),
    supabase.from('spec_presets').select('id, name, items, start_time').order('name'),
    supabase.from('equipment').select('category, name, section, catalog_group'),
  ]);
  if (!me.canEdit) redirect('/');
  if (error || rowsError) throw error || rowsError; // not "no specs"
  return (
    <main className="page">
      <div className="row"><h1 className="display" style={{ fontSize: 30 }}>מפרטים</h1></div>
      <Link href="/presets/new" className="btn cta-big"><span className="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>מפרט חדש</Link>
      {presets.length
        ? <div className="spec-list">{presets.map((p) => <PresetCard key={p.id} p={p} rows={rows} href={`/presets/${p.id}`} />)}</div>
        : <p className="muted">מפרט שמור הוא רשימת ציוד מוכנה. בונים אותו פעם אחת, ובאירוע חדש מתחילים ממנו.</p>}
    </main>
  );
}

