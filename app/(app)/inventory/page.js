import InventoryPicker from '@/components/InventoryPicker';
import GearCameraButton from '@/components/GearCameraButton';
import ImportGearList from '@/components/ImportGearList';
import { requireAdmin, getClient } from '@/lib/session';
import catalog from '@/lib/catalog.json';

export const dynamic = 'force-dynamic';

export default async function Inventory() {
  const supabase = await getClient();
  const [, { data: owned }] = await Promise.all([requireAdmin(), supabase.from('equipment').select('category, name, quantity')]);
  return (
    <>
      <main className="page">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <h1 className="display" style={{ fontSize: 28 }}>מה יש לך במחסן?</h1>
          <p className="muted">לוחצים על קטגוריה, מסמנים מה יש וכמה. הדגמים כבר כאן, אין צורך להקליד.</p>
        </div>
        <ImportGearList />
        <GearCameraButton sub="פריט בודד: מצלמים ונותנים לו שם" />
        <InventoryPicker catalog={catalog} owned={owned || []} />
      </main>
    </>
  );
}
