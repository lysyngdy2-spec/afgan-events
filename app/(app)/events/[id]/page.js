import FreshLink from '@/components/FreshLink';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import CalendarButton from '@/components/CalendarButton';
import AnswerButtons from '@/components/AnswerButtons';
import EventSetupFigure from '@/components/EventSetupFigure';
import LoadChecklist from '@/components/LoadChecklist';
import SpecText from '@/components/SpecText';
import { noSpecTable, SPEC_BUCKET } from '@/lib/eventSpec';
import { withGroups } from '@/lib/catalogGroups';
import { getMe, getClient } from '@/lib/session';
import { hm, shekel, dayName, shortDate, daysUntil, wazeUrl } from '@/lib/format';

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
  const statusLabel = { confirmed: ['אישר', 'var(--green)'], pending: ['ממתין', 'var(--amber)'], declined: ['לא יכול', 'var(--red-text)'] };

  return (
    <>
      <main className="page">
        {cal === '1' && <p className="glass pop" role="status" style={{ padding: '12px 16px', borderRadius: 16, color: 'var(--green)' }}>✓ נשמר ונשלח ליומן גוגל של הצוות</p>}
        {cal === '0' && <p className="glass pop" role="status" style={{ padding: '12px 16px', borderRadius: 16, color: 'var(--amber)' }}>נשמר באפליקציה. ליומן גוגל זה לא נשלח. אפשר לנסות שוב בכפתור למטה.</p>}
        {me.canEdit && e.status !== 'cancelled' && !(cal === '1') && !e.google_event_id && <CalendarButton id={id} email={me.profile.email} />}
        <div className="row">
          <Link href="/events" className="small">→ כל האירועים</Link>
          {me.canEdit && <FreshLink href={`/events/${id}/edit`} className="btn ghost" style={{ height: 44 }}>עריכה</FreshLink>}
        </div>

        <div className="glass-amber card" style={{ padding: 20, gap: 12 }}>
          <div className="row">
            <span className="display" style={{ fontSize: 30, color: 'var(--amber)', lineHeight: 1 }}>{daysUntil(e.event_date)}</span>
            <span className="small" style={{ color: '#E8DCC4' }}>{dayName(e.event_date)} {shortDate(e.event_date)}</span>
          </div>
          <h1 style={{ fontSize: 24 }}>{e.title}{e.status === 'cancelled' ? ' (בוטל)' : ''}</h1>
          {e.status === 'cancelled' && e.cancelled_at && <p className="small" style={{ color: 'var(--red-text)' }}>בוטל. יימחק אוטומטית ב־{shortDate(new Date(new Date(e.cancelled_at).getTime() + 2 * 864e5).toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' }))}</p>}
          <div className="grid3">
            {[['הקמה', e.setup_time], ['התחלה', e.start_time], ['פירוק', e.end_time]].map(([l, t]) => (
              <div key={l} style={{ background: 'rgba(0,0,0,0.28)', borderRadius: 14, padding: '10px 12px' }}>
                <div className="small" style={{ color: '#E8DCC4' }}>{l}</div>
                <div style={{ fontSize: 19, fontWeight: 700 }}><bdi>{hm(t) || '—'}</bdi></div>
              </div>
            ))}
          </div>
          {e.location && <a className="btn" href={wazeUrl(e.location)} target="_blank" rel="noreferrer">נווט בוויז · {e.location}</a>}
        </div>

        {(e.contact_name || e.contact_phone) && (
          <section className="glass card">
            <div className="row">
              <span><span className="small muted">איש קשר במקום</span><br />{e.contact_name || <bdi>{e.contact_phone}</bdi>}</span>
              {e.contact_phone && <a className="btn ghost" style={{ height: 44 }} href={`tel:${e.contact_phone}`} aria-label={`התקשר ל${e.contact_name || e.contact_phone}`}>חייג</a>}
            </div>
          </section>
        )}

        {mine && <AnswerButtons eventId={id} status={mine.status} />}

        <section className="glass card">
          <h2 style={{ fontSize: 16 }}>צוות</h2>
          {e.event_staff.length === 0 && <p className="muted small">עוד לא שובץ אף אחד.</p>}
          {e.event_staff.map((s) => (
            <div key={s.user_id} className="list-row">
              <span>{s.profiles?.name}{s.user_id === me.user.id ? ' (אתה)' : ''}</span>
              <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <span className="small" style={{ color: statusLabel[s.status][1] }}>{statusLabel[s.status][0]}</span>
                {s.profiles?.phone && <a href={`tel:${s.profiles.phone}`} aria-label={`התקשר ל${s.profiles.name}`} style={{ padding: 8 }}>חייג</a>}
              </span>
            </div>
          ))}
        </section>

        {vendors?.length > 0 && (
          <section className="glass card">
            <h2 style={{ fontSize: 16 }}>ספקים חיצוניים</h2>
            {vendors.map((v, i) => (
              <div key={i} className="list-row"><span>{v.type} · {v.name}</span><span className="small muted">{v.arrival_time ? <>מגיע <bdi>{hm(v.arrival_time)}</bdi></> : ''}</span></div>
            ))}
          </section>
        )}

        {spec && (
          <section className="glass card">
            <h2 style={{ fontSize: 16 }}>מפרט</h2>
            {spec.file_path && (file
              ? (
                <a className="spec-file" href={file} target="_blank" rel="noreferrer">
                  <svg className="rider-ico" viewBox="0 0 24 24" aria-hidden><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></svg>
                  <span className="nm"><bdi>{spec.file_name || 'קובץ מפרט'}</bdi></span>
                  <span className="go">פתח</span>
                </a>
              )
              : <p className="small warn">הקובץ {spec.file_name} לא נטען. רענן ונסה שוב.</p>)}
            {spec.body && <SpecText text={spec.body} />}
          </section>
        )}
        {!spec && gear.length === 0 && me.canEdit && e.status !== 'cancelled' && <FreshLink href={`/events/${id}/edit?spec=1`} className="btn ghost">+ הוסף מפרט</FreshLink>}
        {gear.length > 0 && <LoadChecklist eventId={id} eventDate={e.event_date} items={gear} canTick={me.canEdit || !!mine} />}

        {e.event_equipment.length > 0 && (
          <EventSetupFigure items={withGroups(e.event_equipment.map((x) => ({ ...x.equipment, quantity: x.quantity })))} />
        )}

        {e.notes && (
          <section className="glass card">
            <h2 style={{ fontSize: 16 }}>הערות</h2>
            <p style={{ whiteSpace: 'pre-line' }}>{e.notes}</p>
          </section>
        )}

        {fin && (
          <section className="glass card">
            <div className="row"><h2 style={{ fontSize: 16 }}>כסף</h2><span className="small muted">רק אתה רואה</span></div>
            <div className="list-row"><span>סכום לגבייה</span><b><bdi>{shekel(fin.price)}</bdi></b></div>
            <div className="list-row"><span>מצב תשלום</span><span>{{ unpaid: 'לא שולם', deposit: 'מקדמה', paid: 'שולם' }[fin.payment_status]}</span></div>
            {fin.client_name && <div className="list-row"><span>לקוח</span><span>{fin.client_name} {fin.client_phone && <a href={`tel:${fin.client_phone}`}><bdi>{fin.client_phone}</bdi></a>}</span></div>}
          </section>
        )}
      </main>
    </>
  );
}
