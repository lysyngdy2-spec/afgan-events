import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import PresetBuilder from '@/components/PresetBuilder';
import { getMe, getClient } from '@/lib/session';
import { withGroups } from '@/lib/catalogGroups';

export const dynamic = 'force-dynamic';

export default async function EditPreset({ params }) {
  const { id } = await params;
  const supabase = await getClient();
  const [me, { data: preset, error }, { data: inventory }] = await Promise.all([
    getMe(),
    supabase.from('spec_presets').select('id, name, icon, items, setup_time, start_time, end_time, notes').eq('id', id).maybeSingle(),
    supabase.from('equipment').select('id, category, name, quantity, photo_url, tone, section, catalog_group'),
  ]);
  if (!me.canEdit) redirect('/');
  if (error) throw error; // a failed lookup, not a missing one
  if (!preset) notFound();
  return (
    <main className="page">
      <div className="row"><Link href="/presets" className="small">חזרה</Link><h1 className="display" style={{ fontSize: 22 }}>עריכת מפרט</h1><span style={{ width: 34 }} /></div>
      <PresetBuilder inventory={withGroups(inventory || [])} preset={preset} />
    </main>
  );
}
