import 'server-only';
import { monthRange } from './data';
import { today } from './format';
import { sumMinutes } from './hours';

const EVENT = 'id, title, event_date, setup_time, start_time, end_time, status';
const counts = (e, now) => e && e.event_date <= now && !['cancelled', 'draft'].includes(e.status);

// Every event a person was on up to today, with the hours they logged, oldest first.
// Someone taken off the crew after logging still has those hours, so both lists are read.
export async function personHours(supabase, userId) {
  const now = today();
  const [staff, logged] = await Promise.all([
    supabase.from('event_staff').select(`event:events!inner(${EVENT})`).eq('user_id', userId).neq('status', 'declined').lte('event.event_date', now),
    supabase.from('work_hours').select(`work_start, work_end, event:events(${EVENT})`).eq('user_id', userId),
  ]);
  if (staff.error || logged.error) throw staff.error || logged.error;
  const rows = new Map();
  const add = (e, start = '', end = '') => {
    if (!counts(e, now)) return;
    rows.set(e.id, {
      id: e.id, title: e.title, date: e.event_date, start, end,
      planStart: (e.setup_time || e.start_time).slice(0, 5), planEnd: e.end_time.slice(0, 5),
    });
  };
  for (const s of staff.data) add(s.event);
  for (const w of logged.data) add(w.event, w.work_start.slice(0, 5), w.work_end.slice(0, 5));
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date) || a.planStart.localeCompare(b.planStart));
}

// One month for the whole crew: { userId: { minutes, missing } }. For who may see hours (RLS gives anyone else only their own rows).
export async function crewMonth(supabase, month) {
  const now = today();
  const [from, to] = monthRange(`${month}-01`);
  const { data, error } = await supabase.from('events')
    .select('id, event_date, status, event_staff(user_id, status), work_hours(user_id, work_start, work_end)')
    .gte('event_date', from).lte('event_date', to < now ? to : now);
  if (error) throw error;
  const by = {};
  const of = (id) => (by[id] ||= { minutes: 0, missing: 0 });
  for (const e of data) {
    if (!counts(e, now)) continue;
    const done = new Set();
    for (const w of e.work_hours) {
      done.add(w.user_id);
      of(w.user_id).minutes += sumMinutes([{ start: w.work_start, end: w.work_end }]);
    }
    for (const s of e.event_staff) if (s.status !== 'declined' && !done.has(s.user_id)) of(s.user_id).missing++;
  }
  return by;
}
