import { getMe } from '@/lib/session';
import { revalidatePath } from 'next/cache';
import MePiles from '@/components/MePiles';
import '@/components/stack.css';

export const dynamic = 'force-dynamic';

async function savePhone(form) {
  'use server';
  const { supabase, user } = await getMe();
  await supabase.from('profiles').update({ phone: String(form.get('phone') || '').trim().slice(0, 30) || null }).eq('id', user.id);
  revalidatePath('/me');
}

async function rotateToken() {
  'use server';
  const { supabase } = await getMe();
  await supabase.rpc('rotate_calendar_token');
  revalidatePath('/me');
}

export default async function Me() {
  const me = await getMe();
  const [{ data: p }, { data: token }] = await Promise.all([
    me.supabase.from('profiles').select('name, email, phone').eq('id', me.user.id).single(),
    me.supabase.rpc('my_calendar_token'),
  ]);
  return (
    <main className="page">
      <div className="head"><h1>{p.name}</h1></div>
      <MePiles email={p.email} phone={p.phone} token={token} savePhone={savePhone} rotateToken={rotateToken} camera={!me.isAdmin} />
    </main>
  );
}
