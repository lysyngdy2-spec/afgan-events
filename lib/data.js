import { today } from './format';

// Upcoming events the caller can see, with crew. RLS decides what "can see" means.
export async function upcomingEvents(supabase, { limit = 30 } = {}) {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, event_date, setup_time, start_time, end_time, location, status, event_staff(user_id, status, profiles(name))')
    .gte('event_date', today())
    .neq('status', 'cancelled')
    .order('event_date')
    .order('start_time')
    .limit(limit);
  if (error) throw error;
  return data;
}

export function monthRange(d = today()) {
  const [y, m] = d.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [`${y}-${String(m).padStart(2, '0')}-01`, `${y}-${String(m).padStart(2, '0')}-${last}`];
}
