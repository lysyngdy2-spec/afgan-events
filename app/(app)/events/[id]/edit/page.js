import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import EventForm from '@/components/EventForm';
import { getMe } from '@/lib/session';
import { eventFormData } from '@/lib/eventFormData';
import { withGroups } from '@/lib/catalogGroups';

export const dynamic = 'force-dynamic';

export default async function EditEvent({ params, searchParams }) {
  const { id } = await params;
  const addSpec = (await searchParams).spec === '1';
  // Role lookup and form queries in one round (RLS hides everything from non-editors anyway).
  const [me, data] = await Promise.all([getMe(), eventFormData(id)]);
  if (!me.canEdit) redirect(`/events/${id}`);
  if (!data.initial) notFound();
  return (
    <main className="page">
      <div className="row">
        <Link href={`/events/${id}`} className="small">ביטול</Link>
        <h1 className="display" style={{ fontSize: 22 }}>עריכת אירוע</h1>
        <Link href={`/events/new?from=${id}`} className="small">שכפל</Link>
      </div>
      <EventForm {...data} specFirst={addSpec} inventory={withGroups(data.inventory)} isAdmin={me.isAdmin} myEmail={me.profile.email} />
    </main>
  );
}
