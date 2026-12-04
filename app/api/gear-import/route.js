import { findMe } from '@/lib/session';
import { hasVision, readGearList, sniffType, pdfPages } from '@/lib/gearImport';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_FILES = 6;
const MAX_BYTES = 4 * 1024 * 1024; // all files together; Vercel caps a request body at 4.5 MB
const MAX_BODY = 4.5 * 1024 * 1024;
const MAX_PDF_PAGES = 20;
const UPSTREAM_MS = 50_000; // under maxDuration, so a slow model ends with our message, not a platform 504

// Per-user throttle, in memory of this server instance only (no external store on the free plan).
// Enough for ~10 people: it stops a stuck button or a script from burning the free Gemini quota;
// Gemini's own 429 still covers the rest.
const WINDOW_MS = 10 * 60 * 1000;
const PER_WINDOW = 15;
const recent = new Map(); // user id -> [timestamps]
const busy = new Set(); // user ids with a read in flight
function allow(id) {
  const now = Date.now();
  const list = (recent.get(id) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= PER_WINDOW) { recent.set(id, list); return false; }
  list.push(now);
  recent.set(id, list);
  if (recent.size > 200) for (const [k, v] of recent) if (!v.some((t) => now - t < WINDOW_MS)) recent.delete(k);
  return true;
}

const OFF = 'קריאת רשימות עוד לא הופעלה באפליקציה (חסר מפתח Gemini). בינתיים אפשר להוסיף פריטים אחד אחד.';
const TYPES = 'אפשר PDF או תמונה (JPG, PNG)';
const BIG = 'הקבצים גדולים מדי יחד (עד 4MB). נסו פחות עמודים.';
const fail = (error, status = 400) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

// A POST from another site would carry the session cookie only in old browsers, but check anyway.
function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  try { return new URL(origin).host === host; } catch { return false; }
}

// POST multipart "file" (one or more): a gear list as PDF or photos. Returns lines to review.
export async function POST(req) {
  if (!sameOrigin(req)) return fail('הבקשה נחסמה', 403);
  let me;
  try { me = await findMe(); } catch { return fail('לא הצלחתי לבדוק הרשאות. נסו שוב בעוד רגע.', 503); }
  if (!me) return fail('צריך להתחבר מחדש', 401);
  if (!me.isAdmin) return fail('רק מנהל יכול לייבא רשימה למחסן', 403);
  const oidc = req.headers.get('x-vercel-oidc-token');
  if (!hasVision(oidc)) return fail(OFF, 503);

  if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return fail(BIG, 413);
  let form;
  try { form = await req.formData(); } catch { return fail('הקובץ גדול מדי. נסו PDF קטן יותר או פחות תמונות.', 413); }
  const files = form.getAll('file').filter((f) => f && typeof f.arrayBuffer === 'function');
  if (!files.length) return fail('לא הגיע קובץ');
  if (files.length > MAX_FILES) return fail(`אפשר עד ${MAX_FILES} קבצים בפעם אחת`);
  let total = 0;
  let pages = 0;
  const parts = [];
  for (const f of files) {
    if (!f.size) return fail('אחד הקבצים ריק');
    total += f.size;
    if (total > MAX_BYTES) return fail(BIG, 413);
    const buf = Buffer.from(await f.arrayBuffer());
    // The bytes decide the type, not what the browser declared.
    const type = sniffType(buf);
    if (!type) return fail(TYPES);
    pages += type === 'application/pdf' ? pdfPages(buf) : 1;
    if (pages > MAX_PDF_PAGES) return fail(`הרשימה ארוכה מדי (עד ${MAX_PDF_PAGES} עמודים). נסו לחלק אותה.`, 413);
    parts.push({ type, b64: buf.toString('base64') });
  }

  if (busy.has(me.user.id)) return fail('כבר קורא רשימה אחת. חכו שתסתיים.', 429);
  if (!allow(me.user.id)) return fail('יותר מדי ניסיונות ברצף. חכו כמה דקות ונסו שוב.', 429);

  const { data: existing, error: readErr } = await me.supabase.from('equipment')
    .select('id, category, name, quantity, catalog_group').order('name').limit(2000);
  if (readErr) return fail('לא הצלחתי לקרוא את המחסן. נסו שוב בעוד רגע.', 503);
  busy.add(me.user.id);
  try {
    const items = await readGearList(parts, existing || [], oidc, AbortSignal.timeout(UPSTREAM_MS));
    return Response.json({ items }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    // Only the status and our own short message: never the provider's body or the request.
    const status = Number.isInteger(e?.status) ? e.status : null;
    const timeout = e?.name === 'TimeoutError' || e?.name === 'AbortError';
    console.error('gear-import failed', status ?? (timeout ? 'timeout' : e?.name || 'error'));
    if (timeout) return fail('הקריאה לקחה יותר מדי זמן. נסו פחות עמודים, או שוב בעוד רגע.', 504);
    if (status === 429) return fail('יותר מדי ניסיונות בדקה האחרונה. חכו דקה ונסו שוב.', 429);
    // No Gemini key and the gateway refused (no credit / not enabled): same as "not set up yet".
    if (!process.env.GEMINI_API_KEY && [401, 402, 403].includes(status)) return fail(OFF, 503);
    if (status === 401 || status === 403) return fail('המפתח לקריאת רשימות לא תקין או לא פעיל.', 502);
    return fail('לא הצלחתי לקרוא את הרשימה. נסו תמונה חדה יותר, או שוב בעוד רגע.', 502);
  } finally {
    busy.delete(me.user.id);
  }
}
