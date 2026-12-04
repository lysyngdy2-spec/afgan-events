import Link from 'next/link';
import { redirect } from 'next/navigation';
import PresetCard from '@/components/PresetCard';
import { getMe, getClient } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function Presets() {
  const supabase = await getClient();
  const [me, { data: presets }] = await Promise.all([
    getMe(),
    supabase.from('spec_presets').select('id, name, icon, items, setup_time, start_time, end_time').order('name'),
  ]);
  if (!me.canEdit) redirect('/');
  return (
    <main className="page">
      <div className="row"><h1 className="display" style={{ fontSize: 30 }}>מפרטים</h1></div>
      <p className="muted">מפרט הוא במה מוכנה: הציוד, השעות וההערות. שומרים אותו מאירוע או בונים כאן, ובאירוע חדש מתחילים ממנו.</p>
      <Link href="/presets/new" className="btn cta-big"><span className="ico"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></span>מפרט חדש</Link>
      <div className="preset-grid">
        {(presets || []).map((p) => <PresetCard key={p.id} p={p} href={`/presets/${p.id}`} />)}
      </div>
    </main>
  );
}

