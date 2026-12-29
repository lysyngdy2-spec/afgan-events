import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import CopyAddress from '@/components/CopyAddress';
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

const En = ({ children }) => <b dir="ltr" style={{ color: 'var(--text)', unicodeBidi: 'isolate' }}>{children}</b>;

export default async function Claude() {
  const { supabase, canEdit } = await getMe();
  const [{ data: grants, error }, h] = await Promise.all([supabase.auth.oauth.listGrants(), headers()]);
  const address = mcpUrl(`${h.get('x-forwarded-proto') || 'https'}://${h.get('host')}`);
  const examples = canEdit
    ? ['יש חתונה ב-12.1 בקיסריה, מ-19:00 עד 01:00. שים את לידור ועידן', 'מי פנוי ביום חמישי בערב?', 'תזיז את ההקמה של מחר לשעה 14:00']
    : ['מה האירועים שלי החודש?', 'תאשר שאני מגיע לאירוע של יום חמישי'];
  return (
    <main className="page">
      <h1 className="display" style={{ fontSize: 30 }}>חיבור לקלוד</h1>
      {error && <p className="glass card" role="status">החיבור לקלוד עוד לא הופעל בשרת.</p>}
      {grants?.length > 0 && (
        <section className="glass card">
          <div className="row"><b>קלוד מחובר</b><span className="dot" style={{ background: 'var(--mint)' }} /></div>
          <form action={disconnect}><button className="btn ghost" style={{ width: '100%' }}>נתק את קלוד</button></form>
        </section>
      )}
      {!error && (
        <section className="glass card">
          <p className="muted">עושים את זה פעם אחת, בדפדפן. מאז זה עובד גם באפליקציה של קלוד בטלפון.</p>
          <ol style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 14 }}>
            <li>מעתיקים את הכתובת.</li>
            <li>פותחים את קלוד, לוחצים <En>Add</En> ואז <En>Add custom connector</En>, ומדביקים.</li>
            <li>לוחצים <En>Connect</En>, נכנסים עם גוגל ומאשרים.</li>
          </ol>
          <CopyAddress address={address} />
          <a className="btn ghost full" href="https://claude.ai/customize/connectors" target="_blank" rel="noopener">פתח את קלוד</a>
        </section>
      )}
      <section className="glass card">
        <h2 style={{ fontSize: 18 }}>מה אפשר להגיד לו</h2>
        {examples.map((x) => <p key={x} className="muted">"{x}"</p>)}
      </section>
    </main>
  );
}
