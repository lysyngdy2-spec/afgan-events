import FreshLink from '@/components/FreshLink';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CalendarButton from '@/components/CalendarButton';
import EventHead from '@/components/EventHead';
import EventSections from '@/components/EventSections';
import Ico from '@/components/Ico';
import '@/components/stack.css';
import { noSpecTable, SPEC_BUCKET } from '@/lib/eventSpec';
import { getMe, getClient } from '@/lib/session';
import { dayCount } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function EventPage({ params, searchParams }) {
  const { id } = await params;
  const cal = (await searchParams).cal;
  // All the lookups at once.
  const supabase = await getClient();
  const [me, { data: e, error }, { data: vendors }, { data: spec, error: specError }] = await Promise.all([
    getMe(),
    supabase.from('events')
      .select('id, title, status, cancelled_at, google_event_id, event_date, setup_time, start_time, end_time, location, notes, contact_name, contact_phone, event_staff(user_id, status, profiles(name, phone)), event_equipment(quantity, loaded_at, profiles(name), equipment(id, name, category, catalog_group, section))')
      .eq('id', id).maybeSingle(),
    supabase.rpc('event_vendor_info', { eid: id }),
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
  const mine = e.event_staff.find((s) => s.user_id === me.user.id);
  const gear = e.event_equipment.map((x) => ({ ...x.equipment, quantity: x.quantity, loaded_at: x.loaded_at, loader: x.profiles?.name || null }));
  const off = e.status === 'cancelled';
  const days = dayCount(e.event_date);

  return (
    <main className="page">
      {cal === '1' && <p className="glass pop" role="status" style={{ padding: '12px 16px', borderRadius: 16, color: 'var(--green)' }}>✓ נשמר ונשלח ליומן גוגל של הצוות</p>}
      {cal === '0' && <p className="glass pop" role="status" style={{ padding: '12px 16px', borderRadius: 16, color: 'var(--amber)' }}>נשמר באפליקציה. ליומן גוגל זה לא נשלח. אפשר לנסות שוב בכפתור למטה.</p>}
      <div className="head">
        <Link href="/events" className="back"><Ico name="back" />אירועים</Link>
        {me.canEdit && <FreshLink href={`/events/${id}/edit`} className="btn ghost">עריכה</FreshLink>}
      </div>

      <EventHead e={e} status={mine?.status} />

      <EventSections e={{ id, title: e.title, event_date: e.event_date, notes: e.notes, event_staff: e.event_staff }} me={{ canEdit: me.canEdit, userId: me.user.id }}
        gear={gear} vendors={vendors} spec={spec} file={file} canStaff={me.canEdit && !off && days >= 0} canTick={me.canEdit || !!mine} />

      {!spec && gear.length === 0 && me.canEdit && !off && <FreshLink href={`/events/${id}/edit?spec=1`} className="btn ghost">+ הוסף מפרט</FreshLink>}
      {me.canEdit && !off && cal !== '1' && !e.google_event_id && <CalendarButton id={id} email={me.profile.email} />}
    </main>
  );
}
