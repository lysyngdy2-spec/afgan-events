'use server';
import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/session';
import { GEAR_TYPES } from '@/lib/setMap';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const n = (v) => Math.max(0, Math.min(999, Math.round(Number(v) || 0)));

// Saves a reviewed gear list in one go.
// lines: [{ id?, name, type, quantity }]  id = an item already in the warehouse -> its quantity becomes `quantity`;
// no id -> a new item (if the same name already exists in that category, it's updated instead of duplicated).
export async function importGearList(lines) {
  const { supabase, user } = await requireAdmin();
  const list = (Array.isArray(lines) ? lines : []).slice(0, 300);
  const { data: have, error: readErr } = await supabase.from('equipment').select('id, category, name, quantity');
  if (readErr) return { error: readErr.message };
  const byId = new Map((have || []).map((e) => [e.id, e]));
  const byName = new Map((have || []).map((e) => [`${e.category}|${e.name}`, e]));

  const updates = new Map(); // id -> quantity
  const inserts = new Map(); // category|name -> row
  for (const l of list) {
    const quantity = n(l?.quantity);
    if (l?.id && UUID.test(l.id) && byId.has(l.id)) {
      if (quantity >= 1) updates.set(l.id, quantity);
      continue;
    }
    const name = String(l?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const t = GEAR_TYPES.find((x) => x.id === l?.type) || GEAR_TYPES.find((x) => x.id === 'power');
    if (!name || quantity < 1) continue;
    const key = `${t.category}|${name}`;
    const same = byName.get(key);
    if (same) { updates.set(same.id, quantity); continue; }
    const prev = inserts.get(key);
    if (prev) prev.quantity = Math.min(999, prev.quantity + quantity);
    else inserts.set(key, { category: t.category, name, quantity, catalog_group: t.group, section: t.sub, added_by: user.id });
  }

  const changed = [...updates].filter(([id, q]) => byId.get(id).quantity !== q);
  const results = await Promise.all([
    inserts.size ? supabase.from('equipment').insert([...inserts.values()]) : {},
    ...changed.map(([id, quantity]) => supabase.from('equipment').update({ quantity }).eq('id', id)),
  ]);
  const failed = results.find((r) => r.error);
  for (const path of ['/inventory', '/events/new', '/presets/new']) revalidatePath(path);
  if (failed) return { error: 'חלק מהפריטים לא נשמרו: ' + failed.error.message };
  return { added: inserts.size, updated: changed.length };
}
