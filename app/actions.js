'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { getMe, requireAdmin } from '@/lib/session';
import { noSpecTable, SPEC_BUCKET, SPEC_PATH } from '@/lib/eventSpec';
import { GEAR_TYPES } from '@/lib/setMap';
import { isSection } from '@/lib/gearCats';
import { today } from '@/lib/format';
import { HM } from '@/lib/hours';
import { notifyAssigned, isPushEndpoint, sendAll, pushReady, firstName } from '@/lib/push';

// Server actions are public POST endpoints: every one checks the role itself (RLS checks again),
// and everything from the browser is validated here before it reaches the database.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isId = (v) => typeof v === 'string' && UUID.test(v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
const time = (v) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v) ? v : null);
// Trimmed text, cut to max, or null.
const clean = (v, max = 200) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) || null : null);
const whole = (v, max = 999) => Math.max(0, Math.min(max, Math.round(Number(v)) || 0));
const money = (v) => { const x = Number(v || 0); return Number.isFinite(x) ? Math.max(0, Math.min(9_999_999, Math.round(x * 100) / 100)) : 0; };
const list = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
const CATEGORIES = new Set(GEAR_TYPES.map((t) => t.category));
const EVENT_STATUS = ['draft', 'confirmed', 'done', 'cancelled'];
const PAY_STATUS = ['unpaid', 'deposit', 'paid'];

export async function answerAssignment(eventId, status) {
  const { supabase, user } = await getMe();
  if (!isId(eventId) || !['confirmed', 'declined'].includes(status)) return;
  const { error } = await supabase.from('event_staff').update({ status }).eq('event_id', eventId).eq('user_id', user.id);
  if (error) return { error: 'התשובה לא נשמרה. נסה שוב.' };
  revalidatePath('/');
  revalidatePath('/events');
  revalidatePath(`/events/${eventId}`);
}

// Who can still be put on an event, with the event that already takes them at those hours (if any).
export async function freeCrew(eventId) {
  const { supabase, canEdit } = await getMe();
  if (!canEdit || !isId(eventId)) return { error: 'אין הרשאה' };
  const [{ data: e, error }, { data: people, error: e2 }] = await Promise.all([
    supabase.from('events').select('event_date, setup_time, start_time, end_time, event_staff(user_id)').eq('id', eventId).maybeSingle(),
    supabase.from('profiles').select('id, name, members!inner(active)').eq('members.active', true).order('name'),
  ]);
  if (error || e2 || !e) return { error: 'רשימת הצוות לא נטענה. נסה שוב.' };
  const { data: taken, error: e3 } = await supabase.rpc('staff_clashes', { p_date: e.event_date, p_setup: e.setup_time, p_start: e.start_time, p_end: e.end_time, p_exclude: eventId });
  if (e3) return { error: 'רשימת הצוות לא נטענה. נסה שוב.' };
  const on = new Set(e.event_staff.map((s) => s.user_id));
  const busy = Object.fromEntries((taken || []).map((c) => [c.user_id, c.event_title]));
  return { people: people.filter((p) => !on.has(p.id)).map((p) => ({ id: p.id, name: p.name, busy: busy[p.id] || null })) };
}

// Puts people on an event without opening the whole form. swap = someone who said no and leaves the list.
export async function assignCrew(eventId, userIds, swap = null) {
  const { supabase, user, canEdit } = await getMe();
  if (!canEdit) return { error: 'אין הרשאה' };
  const ids = [...new Set(list(userIds, 50).filter(isId))];
  if (!isId(eventId) || !ids.length || (swap && !isId(swap))) return { error: 'לא נבחר אף אחד' };
  const { data: e } = await supabase.from('events').select('id, title, event_date, status').eq('id', eventId).maybeSingle();
  if (!e || e.status === 'cancelled') return { error: 'האירוע לא נמצא' };
  // Someone who was added meanwhile keeps the answer they gave; only the rows really added come back.
  const { data: added, error } = await supabase.from('event_staff')
    .upsert(ids.map((user_id) => ({ event_id: eventId, user_id })), { onConflict: 'event_id,user_id', ignoreDuplicates: true }).select('user_id');
  if (error) return { error: 'השיבוץ לא נשמר. נסה שוב.' };
  // Only if they still say no: a changed answer keeps them on the event.
  if (swap) await supabase.from('event_staff').delete().eq('event_id', eventId).eq('user_id', swap).eq('status', 'declined');
  const notify = added.map((a) => a.user_id).filter((u) => u !== user.id);
  if (notify.length && e.status === 'confirmed') {
    after(() => notifyAssigned(supabase, { id: e.id, title: e.title, event_date: e.event_date }, notify).catch((x) => console.error('push', x?.message)));
  }
  revalidatePath('/');
  revalidatePath('/events');
  revalidatePath(`/events/${eventId}`);
  return { ok: true };
}

// The event's own spec (text and/or file). An empty one removes the row: an event without a spec.
async function saveSpec(supabase, event_id, spec) {
  const body = clean(spec.body, 20000);
  const file_path = SPEC_PATH.test(spec.file_path || '') ? spec.file_path : null;
  const { data: old, error: readError } = await supabase.from('event_specs').select('file_path').eq('event_id', event_id).maybeSingle();
  if (readError) return noSpecTable(readError) && !body && !file_path ? {} : { error: readError };
  if (!body && !file_path && !old) return {};
  const { error } = body || file_path
    ? await supabase.from('event_specs').upsert({ event_id, body, file_path, file_name: file_path ? clean(spec.file_name, 200) : null, updated_at: new Date().toISOString() })
    : await supabase.from('event_specs').delete().eq('event_id', event_id);
  if (error) return { error };
  // The replaced file goes too, unless a copied event still points at it.
  if (old?.file_path && old.file_path !== file_path) {
    after(async () => {
      const { count, error: e } = await supabase.from('event_specs').select('event_id', { count: 'exact', head: true }).eq('file_path', old.file_path);
      if (!e && count === 0) await supabase.storage.from(SPEC_BUCKET).remove([old.file_path]);
    });
  }
  return {};
}

// data comes from EventForm as one object. Only the fields below are read from it.
export async function saveEvent(data) {
  const { supabase, user, isAdmin, canEdit } = await getMe();
  if (!canEdit) return { error: 'אין הרשאה' };
  if (!data || typeof data !== 'object') return { error: 'חסרים שם, תאריך או שעות' };
  const title = clean(data.title, 120);
  const start_time = time(data.start_time);
  const end_time = time(data.end_time);
  if (!title || !isDate(data.event_date) || !start_time || !end_time) return { error: 'חסרים שם, תאריך או שעות' };
  if (data.setup_time && !time(data.setup_time)) return { error: 'שעת ההקמה לא תקינה' };
  if (data.id && !isId(data.id)) return { error: 'האירוע לא נמצא' };
  if (list(data.equipment, Infinity).length > 500 || list(data.crew, Infinity).length > 200 || list(data.vendors, Infinity).length > 50) {
    return { error: 'יותר מדי פריטים באירוע אחד' };
  }

  const row = {
    title, event_date: data.event_date, setup_time: time(data.setup_time),
    start_time, end_time, location: clean(data.location, 300), notes: clean(data.notes, 4000),
    contact_name: clean(data.contact_name, 120), contact_phone: clean(data.contact_phone, 40),
    status: EVENT_STATUS.includes(data.status) ? data.status : 'confirmed',
    updated_at: new Date().toISOString(),
  };
  let id = data.id;
  if (id) {
    const { error } = await supabase.from('events').update(row).eq('id', id);
    if (error) return { error: error.message };
  } else {
    // The form picks the id, so a save sent again after a lost answer lands on the same event.
    const new_id = isId(data.new_id) ? data.new_id : crypto.randomUUID();
    const { error } = await supabase.from('events').insert({ ...row, id: new_id, created_by: user.id });
    if (error?.code === '23505') {
      const again = await supabase.from('events').update(row).eq('id', new_id);
      if (again.error) return { error: again.error.message };
    } else if (error) return { error: error.message };
    id = new_id;
  }

  // Crew: keep answers of people who stay, add new as pending.
  // Equipment: drop removed lines, upsert the rest so "loaded" ticks survive an edit.
  // Only the three key columns are sent, so the upsert never touches loaded_at / loaded_by.
  const eqQty = new Map();
  for (const x of list(data.equipment, 500)) {
    const quantity = whole(x?.quantity, 9999);
    if (isId(x?.id) && quantity > 0) eqQty.set(x.id, quantity);
  }
  const eq = [...eqQty].map(([equipment_id, quantity]) => ({ event_id: id, equipment_id, quantity }));
  const dropEq = supabase.from('event_equipment').delete().eq('event_id', id);
  const [{ data: oldCrew }, dropped] = await Promise.all([
    supabase.from('event_staff').select('user_id').eq('event_id', id),
    eq.length ? dropEq.not('equipment_id', 'in', `(${eq.map((x) => x.equipment_id).join(',')})`) : dropEq,
  ]);
  if (dropped.error) return { error: 'האירוע נשמר, אבל הציוד לא: ' + dropped.error.message, id };
  const keep = new Set(list(data.crew, 200).filter(isId));
  const gone = (oldCrew || []).map((c) => c.user_id).filter((u) => !keep.has(u));
  const had = new Set((oldCrew || []).map((c) => c.user_id));
  const added = [...keep].filter((u) => !had.has(u)).map((u) => ({ event_id: id, user_id: u }));
  // Money and vendors don't depend on the crew/equipment writes, so all of it goes out together.
  const adminWork = isAdmin ? (async () => {
    const vs = list(data.vendors, 50).filter((v) => clean(v?.name)).map((v) => ({
      event_id: id, type: clean(v.type, 40) || 'ספק', name: clean(v.name, 120), arrival_time: time(v.arrival_time),
      cost: money(v.cost), paid_by: v.paid_by === 'client' ? 'client' : 'us', status: v.status === 'confirmed' ? 'confirmed' : 'pending',
    }));
    const [fin, del] = await Promise.all([
      supabase.from('event_finance').upsert({
        event_id: id, price: money(data.price), payment_status: PAY_STATUS.includes(data.payment_status) ? data.payment_status : 'unpaid',
        client_name: clean(data.client_name, 120), client_phone: clean(data.client_phone, 40),
      }),
      supabase.from('event_vendors').delete().eq('event_id', id),
    ]);
    const ins = !del.error && vs.length ? await supabase.from('event_vendors').insert(vs) : {};
    return fin.error || del.error || ins.error ? { error: (fin.error || del.error || ins.error) } : {};
  })() : {};
  const results = await Promise.all([
    gone.length ? supabase.from('event_staff').delete().eq('event_id', id).in('user_id', gone) : {},
    added.length ? supabase.from('event_staff').insert(added) : {},
    eq.length ? supabase.from('event_equipment').upsert(eq, { onConflict: 'event_id,equipment_id' }) : {},
    adminWork,
    // A form opened before this version has no spec field: leave what's there.
    data.spec && typeof data.spec === 'object' ? saveSpec(supabase, id, data.spec) : {},
  ]);
  const failed = results.find((r) => r.error);
  if (failed) return { error: 'האירוע נשמר, אבל חלק מהפרטים לא: ' + failed.error.message, id };

  // Push to everyone just added (they start as 'pending'), except whoever is saving.
  // after(): the save answers right away, the pushes go out once the response is sent.
  const notify = added.map((a) => a.user_id).filter((u) => u !== user.id);
  if (notify.length && row.status === 'confirmed') {
    after(() => notifyAssigned(supabase, { id, title, event_date: row.event_date }, notify).catch((e) => console.error('push', e?.message)));
  }

  revalidatePath('/');
  revalidatePath('/events');
  return { id };
}

// Push subscriptions: each phone saves and removes only its own (RLS push_own checks it too).
const B64URL = /^[A-Za-z0-9_-]{16,200}={0,2}$/;
export async function savePushSubscription(sub) {
  const { supabase, user } = await getMe();
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!isPushEndpoint(endpoint) || !B64URL.test(p256dh || '') || !B64URL.test(auth || '')) return { error: 'הטלפון החזיר מנוי לא תקין' };
  const { error } = await supabase.from('push_subscriptions')
    .upsert({ endpoint, user_id: user.id, p256dh, auth }, { onConflict: 'endpoint' });
  // 42501: the row exists and belongs to someone else (two people used the app on one phone).
  return error ? { error: 'לא הצלחתי לשמור את המנוי', taken: error.code === '42501' } : { ok: true };
}

export async function removePushSubscription(endpoint) {
  const { supabase, user } = await getMe();
  if (typeof endpoint !== 'string' || endpoint.length > 1000) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', endpoint).eq('user_id', user.id);
}

// "Send me a test": to this user's own phones only.
export async function testPush() {
  const { supabase, user, profile } = await getMe();
  if (!pushReady()) return { error: 'ההתראות עוד לא הוגדרו בשרת' };
  const { data: subs } = await supabase.from('push_subscriptions').select('endpoint, p256dh, auth').eq('user_id', user.id);
  if (!subs?.length) return { error: 'הטלפון הזה עוד לא רשום להתראות' };
  const { sent, gone } = await sendAll(subs, {
    title: 'Afgan S&L',
    body: `${firstName(profile.name)}, ככה תיראה התראה כשמשבצים אותך לאירוע.`,
    url: '/me',
    tag: 'test',
  });
  if (gone.length) await supabase.from('push_subscriptions').delete().in('endpoint', gone).eq('user_id', user.id);
  return sent ? { ok: true } : { error: 'שירות ההתראות לא קיבל את ההודעה. נסה לכבות ולהדליק שוב.' };
}

export async function deleteEvent(id) {
  const { supabase, canEdit } = await getMe();
  if (!canEdit) return { error: 'אין הרשאה' };
  if (!isId(id)) return { error: 'האירוע לא נמצא' };
  const { error } = await supabase.from('events').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', id);
  revalidatePath('/');
  revalidatePath('/events');
  return error ? { error: error.message } : { ok: true };
}

// What the browser needs to write this event into Google Calendar. No money.
export async function calendarPayload(id) {
  const { supabase, canEdit, profile } = await getMe();
  if (!canEdit || !isId(id)) return null;
  const { data: e } = await supabase.from('events')
    .select('id, title, event_date, setup_time, start_time, end_time, location, notes, contact_name, contact_phone, status, google_event_id, event_staff(status, profiles(email, name))')
    .eq('id', id).maybeSingle();
  if (!e) return null;
  const crew = (e.event_staff || []).filter((s) => s.status !== 'declined' && s.profiles);
  const from = (e.setup_time || e.start_time).slice(0, 5);
  const to = e.end_time.slice(0, 5);
  let endDate = e.event_date;
  if (to <= e.start_time.slice(0, 5)) {
    const d = new Date(e.event_date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1);
    endDate = d.toISOString().slice(0, 10);
  }
  const url = `https://afgan-sl.vercel.app/events/${e.id}`;
  return {
    google_event_id: e.google_event_id, title: e.title, location: e.location, url,
    start: `${e.event_date}T${from}:00`, end: `${endDate}T${to}:00`,
    cancelled: e.status === 'cancelled',
    attendees: crew.map((s) => s.profiles.email).filter((m) => m !== profile.email),
    description: [
      e.setup_time ? `הקמה ${from}, אירוע ${e.start_time.slice(0, 5)} עד ${to}` : null,
      crew.length ? `צוות: ${crew.map((s) => s.profiles.name).join(', ')}` : null,
      e.contact_name || e.contact_phone ? `איש קשר במקום: ${[e.contact_name, e.contact_phone].filter(Boolean).join(' ')}` : null,
      e.notes || null,
      `כל הפרטים באפליקציה: ${url}`,
    ].filter(Boolean).join('\n'),
  };
}

export async function setGoogleEventId(id, googleId) {
  const { supabase, canEdit } = await getMe();
  if (!canEdit || !isId(id)) return;
  await supabase.from('events').update({ google_event_id: googleId ? String(googleId).slice(0, 200) : null }).eq('id', id);
}

export async function clashes(p) {
  const { supabase, canEdit } = await getMe();
  if (!canEdit || !p || !isDate(p.event_date) || !time(p.start_time) || !time(p.end_time)) return { staff: [], booked: [] };
  const args = { p_date: p.event_date, p_setup: time(p.setup_time), p_start: p.start_time, p_end: p.end_time, p_exclude: isId(p.id) ? p.id : null };
  const [{ data: staff }, { data: booked }] = await Promise.all([
    supabase.rpc('staff_clashes', args),
    supabase.rpc('equipment_booked', args),
  ]);
  return { staff: staff || [], booked: booked || [] };
}

// Presets ("תבניות"): built by Nir or an editor. Gear is stored by catalog model
// (category + name), so a template can hold gear that isn't in the warehouse yet.
const ICONS = ['sound', 'lights', 'mic', 'stage', 'party', 'wedding', 'talk', 'dj'];
const hhmm = (t) => (/^\d{2}:\d{2}/.test(t || '') ? t.slice(0, 5) : null);
export async function savePreset(p) {
  const { supabase, user, canEdit, isAdmin } = await getMe();
  if (!canEdit) return { error: 'אין הרשאה' };
  if (!p || typeof p !== 'object' || (p.id && !isId(p.id))) return { error: 'המפרט לא נמצא' };
  const name = clean(p.name, 60) || '';
  const items = list(p.items, 300)
    .map((x) => ({ category: clean(x?.category, 60), name: clean(x?.name, 120), quantity: whole(x?.quantity) }))
    .filter((x) => x.category && x.name && x.quantity > 0);
  if (!name) return { error: 'צריך שם למפרט' };
  if (!items.length) return { error: 'המפרט ריק. הוסף לפחות פריט ציוד אחד.' };
  const row = {
    name, items, icon: ICONS.includes(p.icon) ? p.icon : 'sound',
    setup_time: hhmm(p.setup_time), start_time: hhmm(p.start_time), end_time: hhmm(p.end_time),
    notes: clean(p.notes, 1000),
    created_by: user.id, updated_at: new Date().toISOString(),
  };
  const q = p.id ? supabase.from('spec_presets').update(row).eq('id', p.id) : supabase.from('spec_presets').insert(row);
  const { data, error } = await q.select('id, name, icon, items, setup_time, start_time, end_time, notes').single();
  if (error) return { error: error.code === '23505' ? 'כבר יש מפרט בשם הזה' : error.message };
  // Nir picks gear he owns: anything new in the template joins the warehouse, so events built
  // from it get real items. Existing quantities are never lowered.
  if (isAdmin) {
    const { data: have } = await supabase.from('equipment').select('category, name');
    const known = new Set((have || []).map((e) => `${e.category}|${e.name}`));
    const add = items.filter((x) => CATEGORIES.has(x.category) && !known.has(`${x.category}|${x.name}`));
    if (add.length) await supabase.from('equipment').insert(add);
  }
  revalidatePath('/presets');
  revalidatePath('/events/new');
  return { preset: data };
}

export async function deletePreset(id) {
  const { supabase, canEdit } = await getMe();
  if (!canEdit) return { error: 'אין הרשאה' };
  if (!isId(id)) return { error: 'המפרט לא נמצא' };
  const { error } = await supabase.from('spec_presets').delete().eq('id', id);
  revalidatePath('/presets');
  revalidatePath('/events/new');
  return error ? { error: error.message } : { ok: true };
}

// Team
export async function saveMember(form) {
  const { supabase } = await requireAdmin();
  const email = String(form.get('email') || '').trim().toLowerCase().slice(0, 254);
  const name = String(form.get('name') || '').trim().slice(0, 80);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) return;
  await supabase.from('members').upsert({
    email, name, role: form.get('role') === 'admin' ? 'admin' : 'worker',
    can_edit_events: form.get('can_edit') === 'on', active: true,
  });
  await supabase.from('rates').upsert({ email, rate_type: form.get('rate_type') === 'hour' ? 'hour' : 'day', amount: money(form.get('rate')) });
  revalidatePath('/team');
  revalidatePath('/manage');
  revalidatePath('/hours/team/[id]', 'page');
}

export async function setMemberActive(email, active) {
  const { supabase, profile } = await requireAdmin();
  if (typeof email !== 'string' || !email || email === profile.email) return;
  await supabase.from('members').update({ active: active === true }).eq('email', email);
  revalidatePath('/team');
  revalidatePath('/manage');
  revalidatePath('/hours/team/[id]', 'page');
}

// Inventory
export async function saveInventory(category, items) {
  const { supabase } = await requireAdmin();
  if (!CATEGORIES.has(category) || !Array.isArray(items) || items.length > 500) return { error: 'הרשימה לא תקינה' };
  const rows = items.map((it) => ({ name: clean(it?.name, 120), quantity: whole(it?.quantity) })).filter((it) => it.name);
  const keep = rows.filter((it) => it.quantity > 0).map((it) => ({ category, name: it.name, quantity: it.quantity }));
  const drop = rows.filter((it) => !(it.quantity > 0)).map((it) => it.name);
  const [a, b] = await Promise.all([
    keep.length ? supabase.from('equipment').upsert(keep, { onConflict: 'category,name' }) : {},
    drop.length ? supabase.from('equipment').delete().eq('category', category).in('name', drop) : {},
  ]);
  revalidatePath('/inventory');
  const error = a.error || b.error;
  return error ? { error: error.code === '23503' ? 'אי אפשר להסיר ציוד שמשובץ לאירוע' : error.message } : { ok: true };
}

// Work hours: each person writes only their own, for an event they were on that has already come.
// RLS (work_hours_*) checks the same crew rule again.
export async function saveHours(eventId, start, end) {
  const { supabase, user } = await getMe();
  if (!isId(eventId)) return { error: 'האירוע לא נמצא' };
  if (!HM.test(start) || !HM.test(end) || start === end) return { error: 'צריך שעת התחלה ושעת סיום שונות' };
  const { data: e } = await supabase.from('events').select('event_date, status').eq('id', eventId).maybeSingle();
  if (!e || e.status === 'cancelled' || e.event_date > today()) return { error: 'אפשר לרשום שעות רק לאירוע שכבר התקיים' };
  const { error } = await supabase.from('work_hours')
    .upsert({ event_id: eventId, user_id: user.id, work_start: start, work_end: end, updated_at: new Date().toISOString() });
  if (error) return { error: error.code === '42501' ? 'אתה לא משובץ לאירוע הזה' : 'השעות לא נשמרו. נסה שוב.' };
  hoursChanged();
  return { ok: true };
}

export async function deleteHours(eventId) {
  const { supabase, user } = await getMe();
  if (!isId(eventId)) return { error: 'האירוע לא נמצא' };
  const { error } = await supabase.from('work_hours').delete().eq('event_id', eventId).eq('user_id', user.id);
  if (error) return { error: 'הרישום לא נמחק. נסה שוב.' };
  hoursChanged();
  return { ok: true };
}

function hoursChanged() {
  revalidatePath('/');
  revalidatePath('/hours', 'layout');
}

// Gear from a photo: any member may add a new model to the warehouse.
export async function addGear(g) {
  const { supabase, user } = await getMe();
  const name = clean(g?.name, 80);
  const category = clean(g?.category, 60);
  const quantity = Math.max(1, whole(g?.quantity));
  if (!name || !category) return { error: 'חסרים שם וסוג' };
  if (!CATEGORIES.has(category)) return { error: 'סוג הציוד לא מוכר' };
  const base = `${String(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, '')}/storage/v1/object/public/equipment/${user.id}/`;
  const tail = typeof g.photo_url === 'string' && g.photo_url.startsWith(base) ? g.photo_url.slice(base.length) : '';
  const photo_url = /^[0-9a-f-]{36}\.(webp|jpg)$/.test(tail) ? g.photo_url : null;
  const tone = /^#[0-9a-fA-F]{6}$/.test(g?.tone || '') ? g.tone : null;
  const section = isSection(g?.section) ? g.section : null;
  const { data, error } = await supabase.from('equipment')
    .insert({ category, name, quantity, photo_url, tone, section, catalog_group: clean(g?.group, 80), added_by: user.id })
    .select('id, category, name, quantity, photo_url, tone, section, catalog_group').single();
  if (error?.code === '23505') {
    // Sent again after a lost answer: the first try did save it, so hand back that row.
    const { data: had } = await supabase.from('equipment')
      .select('id, category, name, quantity, photo_url, tone, section, catalog_group')
      .eq('category', category).eq('name', name).eq('added_by', user.id).eq('quantity', quantity).maybeSingle();
    return had ? { row: { ...had, group: had.catalog_group } } : { error: 'הדגם הזה כבר במחסן' };
  }
  if (error) return { error: error.message };
  for (const path of ['/inventory', '/events/new', '/presets/new']) revalidatePath(path);
  return { row: { ...data, group: data.catalog_group } };
}
