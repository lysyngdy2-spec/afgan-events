import { redirect } from 'next/navigation';
import { getMe } from '@/lib/session';
import { AUTHORIZATION_ID, isClaude } from '@/lib/mcp/consent';
import SubmitButton from './SubmitButton';

// Supabase Auth sends people here when they press "Connect" in Claude.
// (Dashboard, Authentication, OAuth Server: authorization path = /oauth/consent)
export const dynamic = 'force-dynamic';
export const metadata = { title: 'חיבור לקלוד · Afgan S&L' };

function Screen({ title, children }) {
  return (
    <main className="page" style={{ minHeight: '100dvh', justifyContent: 'center', gap: 22, paddingBottom: 'calc(22px + env(safe-area-inset-bottom))' }}>
      <img src="/icons/logo-white.png" alt="Afgan Sound & Light" width="96" height="96" style={{ margin: '0 auto' }} />
      <h1 className="display" style={{ fontSize: 28, textAlign: 'center' }}>{title}</h1>
      {children}
    </main>
  );
}
const Problem = ({ children }) => (
  <Screen title="החיבור לא הושלם">
    <p className="muted" style={{ textAlign: 'center' }}>{children}</p>
    <a className="btn ghost full" href="/">לאפליקציה</a>
  </Screen>
);

async function decide(form) {
  'use server';
  const { supabase } = await getMe();
  const id = String(form.get('id') || '');
  if (!AUTHORIZATION_ID.test(id)) redirect('/');
  // Read again here: a server action is a public endpoint, so what the screen checked doesn't count.
  const { data: asked } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (!asked || !isClaude(asked.redirect_uri || asked.redirect_url)) redirect(`/oauth/consent?authorization_id=${id}`);
  if (asked.redirect_url) redirect(asked.redirect_url);
  const answer = form.get('answer') === 'yes' ? 'approveAuthorization' : 'denyAuthorization';
  const { data } = await supabase.auth.oauth[answer](id, { skipBrowserRedirect: true });
  redirect(isClaude(data?.redirect_url) ? data.redirect_url : '/oauth/consent?e=1');
}

const Answer = ({ id, answer, ...button }) => (
  <form action={decide}>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="answer" value={answer} />
    <SubmitButton {...button} />
  </form>
);

export default async function Consent({ searchParams }) {
  const id = (await searchParams).authorization_id;
  const { supabase, profile, canEdit } = await getMe();
  if (typeof id !== 'string' || !AUTHORIZATION_ID.test(id)) return <Problem>חזור לקלוד ולחץ שוב על Connect.</Problem>;
  const { data: asked, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !asked) return <Problem>הבקשה פגה או שכבר נענתה. חזור לקלוד ולחץ שוב על Connect.</Problem>;
  if (!isClaude(asked.redirect_uri || asked.redirect_url)) return <Problem>הבקשה הזו לא הגיעה מקלוד, אז היא נחסמה. אפשר לחבר לאפליקציה רק את קלוד.</Problem>;
  // Approved before: straight back to Claude.
  if (asked.redirect_url) redirect(asked.redirect_url);

  const can = canEdit
    ? ['לראות את האירועים, הצוות והמפרטים', 'לקבוע, לשנות ולבטל אירועים', 'לענות בשמך אם אתה מגיע']
    : ['לראות את האירועים שלך', 'לענות בשמך אם אתה מגיע'];
  return (
    <Screen title="לחבר את קלוד?">
      <section className="glass card">
        <p>קלוד יוכל, בשמך (<b>{profile.name}</b>):</p>
        <ul style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 6 }}>{can.map((c) => <li key={c}>{c}</li>)}</ul>
        <p className="small muted">{canEdit ? 'צוות שתשבץ דרכו מקבל התראה מיד. לפני ביטול אירוע הוא יראה לך סיכום ויבקש אישור. ' : ''}מחירים ותשלומים לא מוצגים לו.</p>
      </section>
      <Answer id={id} answer="yes" className="btn accent full">חבר את קלוד</Answer>
      <Answer id={id} answer="no" className="btn ghost full">לא עכשיו</Answer>
    </Screen>
  );
}
