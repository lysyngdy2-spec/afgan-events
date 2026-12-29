import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { dayName, hm, shortDate, today } from '@/lib/format';
import { noSpecTable } from '@/lib/eventSpec';
import { notifyAssigned } from '@/lib/push';

// What Claude can do in the app. Every function gets `me` (lib/mcp/auth.js) and returns text for Claude;
// anything the person has to fix is thrown as Refusal and reaches Claude as a tool error.
// Unlike saveEvent (app/actions.js), which replaces the whole event from a full form, these write only
// what was asked for: a chat never knows the price or the gear, so it must not be able to reset them.
export class Refusal extends Error {}
const no = (text) => { throw new Refusal(text); };
const check = ({ data, error }, what = 'הפעולה לא הצליחה') => {
  if (error) { console.error('mcp', error.code, error.message); no(`${what}. נסה שוב עוד רגע.`); }
  return data;
};

const ANSWER = { pending: 'ממתין לתשובה', confirmed: 'אישר', declined: 'לא יכול' };
const day = (d) => `${dayName(d)} ${shortDate(d)}.${d.slice(0, 4)}`;
const hours = (e) => `${hm(e.start_time)} עד ${hm(e.end_time)}${e.setup_time ? `, הקמה ${hm(e.setup_time)}` : ''}`;
const FIELDS = 'id, title, event_date, setup_time, start_time, end_time, location, notes, contact_name, contact_phone, status';
const COLUMNS = { title: 'title', date: 'event_date', start_time: 'start_time', end_time: 'end_time', setup_time: 'setup_time', location: 'location', notes: 'notes', contact_name: 'contact_name', contact_phone: 'contact_phone' };
// '' clears an optional field.
const toRow = (input) => Object.fromEntries(Object.entries(COLUMNS).filter(([k]) => input[k] !== undefined).map(([k, col]) => [col, input[k] === '' ? null : input[k]]));

const editorOnly = (me) => { if (!me.canEdit) no('אין לך הרשאה לקבוע או לשנות אירועים באפליקציה. אפשר לבקש מניר לפתוח לך הרשאה במסך הצוות.'); };
const futureOnly = (date) => { if (date < today()) no(`התאריך ${day(date)} כבר עבר. היום ${day(today())}.`); };

async function team(me) {
  return check(await me.supabase.from('profiles').select('id, name, members!inner(active)').eq('members.active', true).order('name'), 'רשימת הצוות לא נטענה');
}

// Names as people say them ("לידור", "כולם") to members. One clear match per name, or a question back.
const plain = (s) => String(s).trim().replace(/\s+/g, ' ').toLowerCase();
function findPeople(names, people) {
  if (names.some((n) => ['כולם', 'כל הצוות', 'everyone', 'all'].includes(plain(n)))) return people;
  const found = new Map();
  for (const said of names) {
    const n = plain(said);
    const exact = people.filter((p) => plain(p.name) === n);
    const hits = exact.length ? exact : people.filter((p) => plain(p.name).split(' ').includes(n));
    if (hits.length !== 1) {
      no(`${hits.length ? `יש כמה אנשים בשם "${said}"` : `אין בצוות מישהו בשם "${said}"`}. בצוות: ${people.map((p) => p.name).join(', ')}. שום דבר לא נשמר.`);
    }
    found.set(hits[0].id, hits[0]);
  }
  return [...found.values()];
}

// Who of these people is already on another event at that time.
async function busy(me, e, people, exclude = null) {
  if (!people.length) return [];
  const rows = check(await me.supabase.rpc('staff_clashes', { p_date: e.event_date, p_setup: e.setup_time || null, p_start: e.start_time, p_end: e.end_time, p_exclude: exclude }), 'בדיקת ההתנגשויות לא הצליחה');
  return people.flatMap((p) => rows.filter((r) => r.user_id === p.id).map((r) => `${p.name} כבר משובץ באותו זמן ל"${r.event_title}"`));
}

// Nothing that reaches other people happens on the first call. It returns a summary and a code made from
// the exact content, and only a second call with that code goes through; changing a detail changes the code.
const codeFor = (me, what) => createHash('sha256').update(JSON.stringify([me.user.id, today(), what])).digest('hex').slice(0, 8);
const ask = (lines, code) => [
  'עוד לא נשמר ולא נשלח כלום. צריך אישור של המשתמש.',
  ...lines,
  `הצג את הסיכום הזה למשתמש ושאל אם לאשר. רק אחרי שהוא מאשר, קרא שוב לאותו כלי עם אותם פרטים ועם confirm_code: ${code}`,
].filter(Boolean).join('\n');

const summary = (e) => [
  `אירוע: ${e.title}`, `מתי: ${day(e.event_date)}, ${hours(e)}`,
  e.location && `איפה: ${e.location}`, e.contact_name || e.contact_phone ? `איש קשר: ${[e.contact_name, e.contact_phone].filter(Boolean).join(' ')}` : null,
  e.notes && `הערות: ${e.notes}`,
].filter(Boolean);

// Adds crew (they start as "pending", like in the app) and alerts them, never the person who is asking.
async function addCrew(me, event, people) {
  if (!people.length) return [];
  const { error } = await me.supabase.from('event_staff').upsert(people.map((p) => ({ event_id: event.id, user_id: p.id })), { onConflict: 'event_id,user_id', ignoreDuplicates: true });
  if (error) { console.error('mcp crew', error.code, error.message); return ['שים לב: האירוע נשמר, אבל הצוות לא. אפשר לנסות שוב עם update_event ו-add_crew.']; }
  const others = people.filter((p) => p.id !== me.user.id);
  const out = [`שובצו: ${people.map((p) => p.name).join(', ')}`];
  if (!others.length || event.status !== 'confirmed') return out;
  const reached = await notifyAssigned(me.supabase, event, others.map((p) => p.id)).catch((x) => { console.error('push', x?.message); return new Set(); });
  const got = others.filter((p) => reached.has(p.id));
  const missed = others.filter((p) => !reached.has(p.id));
  if (got.length) out.push(`התראה נשלחה ל: ${got.map((p) => p.name).join(', ')}`);
  if (missed.length) out.push(`לא קיבלו התראה כי היא לא מופעלת אצלם בטלפון: ${missed.map((p) => p.name).join(', ')}. הם יראו את האירוע כשיפתחו את האפליקציה.`);
  return out;
}

// The spec text only. A file attached to the event in the app stays.
async function saveSpecText(me, event_id, body) {
  if (!body) return [];
  const { error } = await me.supabase.from('event_specs').upsert({ event_id, body, updated_at: new Date().toISOString() });
  return error ? ['שים לב: האירוע נשמר, אבל המפרט לא.'] : ['המפרט נשמר'];
}

async function loadEvent(me, id) {
  const e = check(await me.supabase.from('events').select(`${FIELDS}, event_staff(user_id, status, profiles(name))`).eq('id', id).maybeSingle(), 'האירוע לא נטען');
  if (!e) no('האירוע לא נמצא, או שאין לך גישה אליו. חפש אותו עם list_events.');
  return e;
}

export async function listEvents(me, { from, to, search }) {
  const start = from || today();
  if (to && to < start) no('תאריך הסיום לפני תאריך ההתחלה.');
  let q = me.supabase.from('events').select(`${FIELDS}, event_staff(user_id, status, profiles(name))`)
    .gte('event_date', start).neq('status', 'cancelled').order('event_date').order('start_time').limit(200);
  if (to) q = q.lte('event_date', to);
  let rows = check(await q, 'האירועים לא נטענו');
  if (search) {
    const s = plain(search);
    rows = rows.filter((e) => [e.title, e.location, e.contact_name, ...e.event_staff.map((x) => x.profiles?.name)].some((v) => v && plain(v).includes(s)));
  }
  const shown = rows.slice(0, 50);
  return [
    `היום ${day(today())}.`,
    shown.length ? `${me.canEdit ? 'אירועים' : 'אירועים שאתה משובץ אליהם'} (${rows.length > shown.length ? `${shown.length} הראשונים מתוך ${rows.length}` : rows.length}):` : 'אין אירועים בטווח הזה.',
    ...shown.map((e) => [
      `- ${day(e.event_date)}, ${hours(e)}: ${e.title}`, e.location, e.status === 'draft' && 'טיוטה',
      e.event_staff.length ? `צוות: ${e.event_staff.map((x) => `${x.profiles?.name} (${ANSWER[x.status]})`).join(', ')}` : 'אין צוות', `event_id: ${e.id}`,
    ].filter(Boolean).join(' | ')),
  ].join('\n');
}

export async function getEvent(me, { event_id }, origin) {
  const [e, gear, spec] = await Promise.all([
    loadEvent(me, event_id),
    me.supabase.from('event_equipment').select('quantity, equipment(name)').eq('event_id', event_id),
    me.supabase.from('event_specs').select('body, file_name, file_path').eq('event_id', event_id).maybeSingle(),
  ]);
  if (spec.error && !noSpecTable(spec.error)) check(spec);
  const items = check(gear, 'הציוד לא נטען');
  return [
    ...summary(e), e.status === 'cancelled' && 'האירוע בוטל',
    `צוות: ${e.event_staff.map((x) => `${x.profiles?.name} (${ANSWER[x.status]})`).join(', ') || 'אין'}`,
    items.length && `ציוד מהמחסן: ${items.map((x) => `${x.equipment?.name} x${x.quantity}`).join(', ')}`,
    spec.data?.body && `מפרט:\n${spec.data.body}`,
    spec.data?.file_path && `לאירוע מצורף קובץ מפרט (${spec.data.file_name || 'קובץ'}), נפתח באפליקציה.`,
    `באפליקציה: ${origin}/events/${e.id}`, `event_id: ${e.id}`,
  ].filter(Boolean).join('\n');
}

export async function listTeam(me, { date, start_time, end_time }) {
  const people = await team(me);
  const names = people.map((p) => `- ${p.name}${p.id === me.user.id ? ' (המשתמש שמדבר איתך)' : ''}`);
  if (!date) return ['הצוות:', ...names].join('\n');
  if (!me.canEdit) no('רק מי שמורשה לקבוע אירועים יכול לבדוק מי פנוי.');
  const taken = await busy(me, { event_date: date, start_time: start_time || '00:00', end_time: end_time || '23:59' }, people);
  return ['הצוות:', ...names, `ב${day(date)}${start_time ? ` משעה ${start_time}` : ''}:`, ...(taken.length ? taken : ['כולם פנויים.'])].join('\n');
}

export async function createEvent(me, input, origin) {
  editorOnly(me);
  futureOnly(input.date);
  const e = { setup_time: null, location: null, notes: null, contact_name: null, contact_phone: null, ...toRow(input), status: 'confirmed' };
  // A call sent again after a lost answer must not make a second event.
  const same = check(await me.supabase.from('events').select('id').eq('event_date', e.event_date).eq('title', e.title).neq('status', 'cancelled').limit(1), 'הבדיקה לא הצליחה');
  const exists = (id) => no(`כבר יש באפליקציה אירוע בשם "${e.title}" ב${day(e.event_date)}, אז לא נוצר עוד אחד. לשינוי שלו: update_event. אם זה אירוע נוסף, תן לו שם אחר. ${id ? `event_id: ${id}` : ''}`);
  if (same.length) exists(same[0].id);
  const people = input.crew?.length ? findPeople(input.crew, await team(me)) : [];
  const clash = await busy(me, e, people);
  const others = people.filter((p) => p.id !== me.user.id);
  const code = codeFor(me, ['create', e, people.map((p) => p.id).sort(), input.spec || null]);
  if (others.length && input.confirm_code !== code) {
    return ask([...summary(e), `צוות: ${people.map((p) => p.name).join(', ')}`, input.spec && 'עם מפרט', ...clash.map((c) => `שים לב: ${c}`), `אחרי האישור תישלח התראה ל: ${others.map((p) => p.name).join(', ')}`], code);
  }
  // The same request twice at once gets the same id, so the second insert fails instead of doubling.
  const key = createHash('sha256').update(`${me.user.id}|${e.event_date}|${e.title}|${e.start_time}`).digest('hex');
  let id = `${key.slice(0, 8)}-${key.slice(8, 12)}-4${key.slice(13, 16)}-8${key.slice(17, 20)}-${key.slice(20, 32)}`;
  let { error } = await me.supabase.from('events').insert({ ...e, id, created_by: me.user.id });
  if (error?.code === '23505') {
    // Taken by an event that was cancelled or renamed since: this is a new one.
    const old = check(await me.supabase.from('events').select('title, event_date, status').eq('id', id).maybeSingle());
    if (old && old.status !== 'cancelled' && old.title === e.title && old.event_date === e.event_date) exists(id);
    id = randomUUID();
    ({ error } = await me.supabase.from('events').insert({ ...e, id, created_by: me.user.id }));
  }
  check({ error }, 'האירוע לא נשמר');
  const [crew, spec] = await Promise.all([addCrew(me, { ...e, id }, people), saveSpecText(me, id, input.spec)]);
  return ['האירוע נשמר באפליקציה.', ...summary(e), ...crew, ...spec, ...clash.map((c) => `שים לב: ${c}`), `קישור: ${origin}/events/${id}`, `event_id: ${id}`].join('\n');
}

export async function updateEvent(me, input, origin) {
  editorOnly(me);
  const patch = toRow(input);
  const adding = input.add_crew?.length, removing = input.remove_crew?.length;
  if (!Object.keys(patch).length && !adding && !removing && !input.spec) no('לא נאמר מה לשנות.');
  const e = await loadEvent(me, input.event_id);
  if (e.status === 'cancelled') no('האירוע הזה בוטל. אפשר לקבוע אירוע חדש במקומו.');
  if (patch.event_date && patch.event_date !== e.event_date) futureOnly(patch.event_date);
  const next = { ...e, ...patch };
  const people = adding || removing ? await team(me) : [];
  const on = new Set(e.event_staff.map((x) => x.user_id));
  const add = adding ? findPeople(input.add_crew, people).filter((p) => !on.has(p.id)) : [];
  // Someone who left the team can still be taken off an event.
  const crewNow = e.event_staff.map((x) => ({ id: x.user_id, name: x.profiles?.name || '' }));
  const gone = removing ? findPeople(input.remove_crew, crewNow) : [];
  const both = gone.find((p) => add.some((a) => a.id === p.id));
  if (both) no(`${both.name} מופיע גם להוספה וגם להסרה.`);
  const staying = crewNow.filter((p) => !gone.some((g) => g.id === p.id) && e.event_staff.find((x) => x.user_id === p.id).status !== 'declined');
  const moved = ['event_date', 'setup_time', 'start_time', 'end_time'].some((k) => k in patch && hm(patch[k]) !== hm(e[k])) || (patch.event_date && patch.event_date !== e.event_date);
  const clash = await busy(me, next, moved ? [...staying, ...add] : add, e.id);
  const others = add.filter((p) => p.id !== me.user.id);
  const code = codeFor(me, ['update', e.id, patch, add.map((p) => p.id).sort(), gone.map((p) => p.id).sort(), input.spec || null]);
  if (others.length && next.status === 'confirmed' && input.confirm_code !== code) {
    return ask([...summary(next), `מתווספים לצוות: ${add.map((p) => p.name).join(', ')}`, gone.length && `יורדים מהצוות: ${gone.map((p) => p.name).join(', ')}`, input.spec && 'המפרט הכתוב יוחלף', ...clash.map((c) => `שים לב: ${c}`), `אחרי האישור תישלח התראה ל: ${others.map((p) => p.name).join(', ')}`], code);
  }
  if (Object.keys(patch).length) check(await me.supabase.from('events').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', e.id), 'השינוי לא נשמר');
  const out = [];
  if (gone.length) {
    check(await me.supabase.from('event_staff').delete().eq('event_id', e.id).in('user_id', gone.map((p) => p.id)), 'השינוי בצוות לא נשמר');
    out.push(`ירדו מהצוות: ${gone.map((p) => p.name).join(', ')}`);
  }
  const [crew, spec] = await Promise.all([addCrew(me, next, add), saveSpecText(me, e.id, input.spec)]);
  if ((moved || 'location' in patch) && staying.some((p) => p.id !== me.user.id)) out.push('הצוות שכבר היה משובץ לא מקבל התראה על שינוי בשעה או במקום, אז כדאי לעדכן אותו.');
  return ['האירוע עודכן באפליקציה.', ...summary(next), ...crew, ...spec, ...out, ...clash.map((c) => `שים לב: ${c}`), `קישור: ${origin}/events/${e.id}`].join('\n');
}

export async function cancelEvent(me, { event_id, confirm_code }) {
  editorOnly(me);
  const e = await loadEvent(me, event_id);
  if (e.status === 'cancelled') return 'האירוע כבר מבוטל.';
  const code = codeFor(me, ['cancel', e.id, e.title, e.event_date]);
  if (confirm_code !== code) return ask(['ביטול האירוע:', ...summary(e), `צוות: ${e.event_staff.map((x) => x.profiles?.name).join(', ') || 'אין'}`, 'אירוע מבוטל נמחק לגמרי אחרי יומיים.'], code);
  check(await me.supabase.from('events').update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', e.id), 'הביטול לא נשמר');
  return `האירוע "${e.title}" ב${day(e.event_date)} בוטל, ויימחק לגמרי אחרי יומיים. האפליקציה לא שולחת לצוות התראה על ביטול, אז כדאי לעדכן אותם.`;
}

export async function answerEvent(me, { event_id, answer }) {
  const e = await loadEvent(me, event_id);
  if (!e.event_staff.some((x) => x.user_id === me.user.id)) no('אתה לא משובץ לאירוע הזה.');
  const status = answer === 'yes' ? 'confirmed' : 'declined';
  check(await me.supabase.from('event_staff').update({ status }).eq('event_id', e.id).eq('user_id', me.user.id), 'התשובה לא נשמרה');
  return `נשמר: ${status === 'confirmed' ? 'אתה מגיע' : 'אתה לא מגיע'} ל"${e.title}" ב${day(e.event_date)}.`;
}
