import { createClient } from '@supabase/supabase-js';
import { sendAll } from '@/lib/push';
import { hoursText, monthLabel } from '@/lib/hours';

export const dynamic = 'force-dynamic';

// Called by the database on the 30th (migration 016) with a one-time token. Anything else gets a 404.
export async function POST(req) {
  const { token } = await req.json().catch(() => ({}));
  if (typeof token !== 'string' || !/^[0-9a-f-]{36}$/i.test(token)) return new Response(null, { status: 404 });
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.rpc('claim_hours_report', { p_token: token });
  if (error) { console.error('hours report', error.message); return new Response(null, { status: 500 }); }
  if (!data.length) return new Response(null, { status: 404 });
  const { month, workers, minutes } = data[0];
  const { sent } = await sendAll(data, {
    title: `דוח שעות ${monthLabel(month.slice(0, 7))}`,
    body: minutes ? `${workers === 1 ? 'עובד אחד דיווח' : `${workers} עובדים דיווחו`} על ${hoursText(minutes)}. לחץ לטבלה של כל עובד.` : 'עוד לא נרשמו שעות החודש. לחץ לרשימת העובדים.',
    url: `/hours/team?m=${month.slice(0, 7)}`,
    tag: `hours-${month}`,
  });
  return Response.json({ sent });
}
