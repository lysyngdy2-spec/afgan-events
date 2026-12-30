import 'server-only';
import { sendNotification } from 'web-push';
import { hm, shortDate } from './format';
import { firstName } from './names';

// Web push (VAPID). Keys live in Vercel env: NEXT_PUBLIC_VAPID_PUBLIC_KEY (the phone needs it to
// subscribe) and VAPID_PRIVATE_KEY (server only). Without them nothing is sent and saving works as before.
const vapid = () => {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return { subject: process.env.VAPID_SUBJECT || 'https://afgan-sl.vercel.app', publicKey, privateKey };
};
export const pushReady = () => Boolean(vapid());

// Only the real push services. A subscription is saved by the browser, so its endpoint is
// user input: without this list the server could be made to POST to any address.
const PUSH_HOSTS = [/^(fcm|android)\.googleapis\.com$/, /^jmt17\.google\.com$/, /^updates\.push\.services\.mozilla\.com$/, /(^|\.)push\.apple\.com$/, /\.notify\.windows\.com$/, /^push\.services\.mozilla\.com$/];
export function isPushEndpoint(v) {
  if (typeof v !== 'string' || v.length > 1000) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.port && PUSH_HOSTS.some((h) => h.test(u.hostname));
  } catch { return false; }
}

export { firstName };

// The wording Elishay asked for: "<first name>, <event> בתאריך <date> ממתין לאישורך."
export const assignmentText = (name, title, date) => `${firstName(name)}, ${title} בתאריך ${shortDate(date)} ממתין לאישורך.`;

// "<first name>, הקמה ב-08:30: <event>, <place>. זמן להתארגן ולצאת."
export const departureText = ({ name, title, location, setup_time, start_time }) =>
  `${firstName(name)}, ${setup_time ? 'הקמה' : 'התחלה'} ב-${hm(setup_time || start_time)}: ${title}${location ? `, ${location}` : ''}. זמן להתארגן ולצאת.`;

// Sends one message to each subscription. Returns the endpoints the push service says are gone.
// ttl(target): seconds the push service keeps trying a phone that is off.
export async function sendAll(targets, message, ttl = () => 3 * 86400) {
  const details = vapid();
  if (!details) return { sent: 0, gone: [], delivered: [] };
  const gone = [];
  const delivered = [];
  await Promise.all(targets.filter((t) => isPushEndpoint(t.endpoint)).map(async (t) => {
    try {
      await sendNotification(
        { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
        JSON.stringify(typeof message === 'function' ? message(t) : message),
        { vapidDetails: details, TTL: ttl(t), urgency: 'high', timeout: 8000 },
      );
      delivered.push(t);
    } catch (err) {
      if (err?.statusCode === 404 || err?.statusCode === 410) gone.push(t.endpoint);
      else console.error('push failed', err?.statusCode || err?.message);
    }
  }));
  return { sent: delivered.length, gone, delivered };
}

// Crew just added to an event: everyone who is still 'pending' there and has a phone subscribed.
// Returns the ids of the people a message went out to.
export async function notifyAssigned(supabase, event, userIds) {
  const reached = new Set();
  if (!pushReady() || !userIds.length) return reached;
  const { data: targets, error } = await supabase.rpc('push_targets', { p_event: event.id, p_users: userIds });
  if (error) { console.error('push targets', error.message); return reached; }
  if (!targets?.length) return reached;
  const { gone, delivered } = await sendAll(targets, (t) => ({
    title: 'Afgan S&L',
    body: assignmentText(t.name, event.title, event.event_date),
    url: `/events/${event.id}`,
    tag: `assign-${event.id}`,
  }));
  if (gone.length) await supabase.rpc('push_forget', { p_event: event.id, p_endpoints: gone });
  for (const t of delivered) reached.add(t.user_id);
  return reached;
}
