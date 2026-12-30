import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import Link from 'next/link';
import ClaudeGuide from '@/components/ClaudeGuide';
import Ico from '@/components/Ico';
import { getMe } from '@/lib/session';
import { mcpUrl } from '@/lib/mcp/auth';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'חיבור לקלוד · Afgan S&L' };

async function disconnect() {
  'use server';
  const { supabase } = await getMe();
  const { data } = await supabase.auth.oauth.listGrants();
  await Promise.all((data || []).map((g) => supabase.auth.oauth.revokeGrant({ clientId: g.client.id })));
  revalidatePath('/claude');
}

export default async function Claude() {
  const { supabase, canEdit } = await getMe();
  const [{ data: grants, error }, h] = await Promise.all([supabase.auth.oauth.listGrants(), headers()]);
  const address = mcpUrl(`${h.get('x-forwarded-proto') || 'https'}://${h.get('host')}`);
  const examples = canEdit
    ? ['יש חתונה ב-12.1 בקיסריה, מ-19:00 עד 01:00', 'מי פנוי ביום חמישי בערב?', 'תזיז את ההקמה של מחר לשעה 14:00']
    : ['מה האירועים שלי החודש?', 'תאשר שאני מגיע לאירוע של יום חמישי'];
  return (
    <main className="page">
      <div className="head"><Link href="/me" className="round" aria-label="חזרה לפרופיל"><Ico name="back" /></Link><h1>חיבור לקלוד</h1></div>
      {error
        ? <p className="glass card" role="status">לא הצלחנו לבדוק את החיבור לקלוד. נסה שוב עוד רגע.</p>
        : <ClaudeGuide address={address} connected={grants?.length > 0} canEdit={canEdit} examples={examples} disconnect={disconnect} />}
    </main>
  );
}
