import { createClient } from '@supabase/supabase-js';
import { departureText, sendAll } from '@/lib/push';

export const dynamic = 'force-dynamic';

// Called by the database two and a half hours before an event (migration 018) with a one-time token.
// Anything else gets a 404.
export async function POST(req) {
  const { token } = (await req.json().catch(() => null)) || {};
  if (typeof token !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) return new Response(null, { status: 404 });
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc('claim_departure_reminders', { p_token: token });
  if (error) { console.error('departure reminder', error.message); return new Response(null, { status: 500 }); }
  if (!data.length) return new Response(null, { status: 404 });
  const { sent } = await sendAll(data, (t) => ({
    title: 'תזכורת לצאת לאירוע',
    body: departureText(t),
    url: `/events/${t.event_id}`,
    tag: `leave-${t.event_id}`,
  }), (t) => Math.max(60, Math.round((new Date(t.leaves_for) - Date.now()) / 1000))); // a phone that was off gets it only while it still helps
  return Response.json({ sent });
}
