import FreshLink from '@/components/FreshLink';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CalendarButton from '@/components/CalendarButton';
import AnswerButtons from '@/components/AnswerButtons';
import EventSections from '@/components/EventSections';
import Ico from '@/components/Ico';
import '@/components/stack.css';
import { noSpecTable, SPEC_BUCKET } from '@/lib/eventSpec';
import { withGroups } from '@/lib/catalogGroups';
import { getMe, getClient } from '@/lib/session';
import { dayCount, dayName, hm, shortDate, wazeUrl, when } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function EventPage({ params, searchParams }) {
  const { id } = await params;
  const cal = (await searchParams).cal;
  // All four lookups at once; RLS hides finance from non-admins, and we also only show it to admins.
  const supabase = await getClient();
  const [me, { data: e, error }, { data: vendors }, { data: finRow }, { data: spec, error: specError }] = await Promise.all([
    getMe(),
    supabase.from('events')
      .select('id, title, status, cancelled_at, google_event_id, event_date, setup_time, start_time, end_time, location, notes, contact_name, contact_phone, event_staff(user_id, status, profiles(name, phone)), event_equipment(quantity, loaded_at, profiles(name), equipment(id, name, category, catalog_group, section))')
      .eq('id', id).maybeSingle(),
    supabase.rpc('event_vendor_info', { eid: id }),
    supabase.from('event_finance').select('price, payment_status, client_name, client_phone').eq('event_id', id).maybeSingle(),
    supabase.from('event_specs').select('body, file_path, file_name').eq('event_id', id).maybeSingle(),
  ]);
  if (error) throw error; // a failed lookup, not a missing event
  if (specError && !noSpecTable(specError)) throw specError;
  if (!e) notFound();
  // The file is private. The link is made here (not on tap) because an installed iPhone app opens an
  // outside address in its own viewer, without this app's sign-in. It lasts a day.
  const file = spec?.file_path
    ? (await supabase.storage.from(SPEC_BUCKET).createSignedUrl(spec.file_path, 86400)).data?.signedUrl || null
    : null;
  const fin = me.isAdmin ? finRow : null;
  const mine = e.event_staff.find((s) => s.user_id === me.user.id);
  const gear = e.event_equipment.map((x) => ({ ...x.equipment, quantity: x.quantity, loaded_at: x.loaded_at, loader: x.profiles?.name || null }));
  const stage = withGroups(e.event_equipment.map((x) => ({ ...x.equipment, quantity: x.quantity })));
  const off = e.status === 'cancelled';
  const goes = off && e.cancelled_at && shortDate(new Date(new Date(e.cancelled_at).getTime() + 2 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }));
  const days = dayCount(e.event_date);
  const contact = e.contact_name || e.contact_phone;

  return (
    <main className="page">
      {cal === '1' && <p className="glass pop" role="status" style={{ padding: '12px 16px', borderRadius: 16, color: 'var(--green)' }}>✓ נשמר ונשלח ליומן גוגל של הצוות</p>}
      {cal === '0' && <p className="glass pop" role="status" style={{ padding: '12px 16px', borderRadius: 16, color: 'var(--amber)' }}>נשמר באפליקציה. ליומן גוגל זה לא נשלח. אפשר לנסות שוב בכפתור למטה.</p>}
      <div className="head">
        <Link href="/events" className="back"><Ico name="back" />אירועים</Link>
        {me.canEdit && <FreshLink href={`/events/${id}/edit`} className="btn ghost">עריכה</FreshLink>}
      </div>

      <section className="next">
        <p className="next-when">{when(e.event_date)}</p>
        <div>
          <h1>{e.title}{off ? ' (בוטל)' : ''}</h1>
          <p className="muted">{dayName(e.event_date)} {shortDate(e.event_date)}{days > 6 ? `, עוד ${days} ימים` : ''}{e.location ? ` · ${e.location}` : ''}</p>
          {goes && <p className="small" style={{ color: 'var(--red-text)' }}>בוטל. יימחק אוטומטית ב־{goes}</p>}
        </div>
        <dl className="times">{[['הקמה', e.setup_time], ['התחלה', e.start_time], ['פירוק', e.end_time]].map(([l, t]) => <div key={l}><dt>{l}</dt><dd><bdi>{hm(t) || 'אין'}</bdi></dd></div>)}</dl>
        {(e.location || e.contact_phone) && (
          <div className="two">
            {e.location && <a className="btn" href={wazeUrl(e.location)} target="_blank" rel="noreferrer">נווט בוויז</a>}
            {e.contact_phone && <a className="btn ghost" href={`tel:${e.contact_phone}`}><span>חייג{e.contact_name ? ` ל${e.contact_name}` : ' לאיש הקשר'}</span></a>}
          </div>
        )}
        {contact && !e.contact_phone && <p className="muted">איש קשר במקום: {e.contact_name}</p>}
        {mine && !off && days >= 0 && <AnswerButtons eventId={id} status={mine.status} />}
      </section>

      <EventSections e={{ id, title: e.title, event_date: e.event_date, notes: e.notes, event_staff: e.event_staff }} me={{ canEdit: me.canEdit, userId: me.user.id }}
        gear={gear} stage={stage} vendors={vendors} spec={spec} file={file} fin={fin} canStaff={me.canEdit && !off && days >= 0} canTick={me.canEdit || !!mine} />

      {!spec && gear.length === 0 && me.canEdit && !off && <FreshLink href={`/events/${id}/edit?spec=1`} className="btn ghost">+ הוסף מפרט</FreshLink>}
      {me.canEdit && !off && cal !== '1' && !e.google_event_id && <CalendarButton id={id} email={me.profile.email} />}
    </main>
  );
}
