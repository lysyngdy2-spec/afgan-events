import 'server-only';
import { getClient, getMe } from './session';
import { noSpecTable } from './eventSpec';

// Everything EventForm needs: crew list, inventory and (when editing/duplicating) the event.
// One round of parallel queries that also runs alongside the role lookup, so the form opens
// in the time of the slowest single query. Money (finance, vendor costs) is only asked for
// when editing/duplicating; RLS returns it to admins only, and it is dropped here for anyone else.
export async function eventFormData(id, { duplicate = false } = {}) {
  const s = await getClient();
  const none = Promise.resolve({ data: null });
  const [me, [{ data: profiles }, { data: inventory }, { data: presets }, { data: e, error }, { data: finance }, { data: vendors }, spec]] = await Promise.all([
    getMe(),
    Promise.all([
      // Active members only, in one query (was profiles + members, joined in JS).
      s.from('profiles').select('id, name, email, members!inner(active)').eq('members.active', true).order('name'),
      s.from('equipment').select('id, category, name, quantity, photo_url, tone, section, catalog_group').order('category').order('name'),
      s.from('spec_presets').select('id, name, icon, items, setup_time, start_time, end_time, notes').order('name'),
      id ? s.from('events')
        .select('id, title, event_date, setup_time, start_time, end_time, location, notes, contact_name, contact_phone, status, google_event_id, event_staff(user_id), event_equipment(equipment_id, quantity)')
        .eq('id', id).maybeSingle() : none,
      id ? s.from('event_finance').select('price, payment_status, client_name, client_phone').eq('event_id', id).maybeSingle() : none,
      id ? s.from('event_vendors').select('type, name, arrival_time, cost, paid_by, status').eq('event_id', id) : none,
      id ? s.from('event_specs').select('body, file_path, file_name').eq('event_id', id).maybeSingle() : none,
    ]),
  ]);
  if (error) throw error; // a failed lookup, not a missing event
  // Without this the form would open as "no spec", and saving would erase the one that's there.
  if (spec.error && !noSpecTable(spec.error)) throw spec.error;
  const money = me.isAdmin;
  let initial = null;
  if (e) {
    initial = { ...e, spec: spec.data || null, crew: e.event_staff.map((x) => x.user_id), equipment: e.event_equipment, finance: money ? finance : null, vendors: money ? (vendors || []).map((v) => ({ ...v, arrival_time: v.arrival_time?.slice(0, 5) || '' })) : [] };
    if (duplicate) initial = { ...initial, id: undefined, event_date: '', google_event_id: undefined, vendors: initial.vendors.map((v) => ({ ...v, status: 'pending' })), finance: initial.finance && { ...initial.finance, payment_status: 'unpaid' } };
  }
  return {
    members: (profiles || []).map(({ id: pid, name, email }) => ({ id: pid, name, email })),
    inventory: inventory || [],
    presets: presets || [],
    initial,
  };
}
