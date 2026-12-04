import { getMe } from '@/lib/session';
import { hasVision, readGearList } from '@/lib/gearImport';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_FILES = 6;
const MAX_BYTES = 4 * 1024 * 1024; // Vercel caps a request body at 4.5 MB
const OK_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];

const OFF = 'קריאת רשימות עוד לא הופעלה באפליקציה (חסר מפתח Gemini). בינתיים אפשר להוסיף פריטים אחד אחד.';
const fail = (error, status = 400) => Response.json({ error }, { status });

// POST multipart "file" (one or more): a gear list as PDF or photos. Returns lines to review.
export async function POST(req) {
  const { supabase, isAdmin } = await getMe();
  if (!isAdmin) return fail('רק מנהל יכול לייבא רשימה למחסן', 403);
  const oidc = req.headers.get('x-vercel-oidc-token');
  if (!hasVision(oidc)) return fail(OFF, 503);

  let form;
  try { form = await req.formData(); } catch { return fail('הקובץ גדול מדי. נסו PDF קטן יותר או פחות תמונות.', 413); }
  const files = form.getAll('file').filter((f) => f && typeof f.arrayBuffer === 'function').slice(0, MAX_FILES);
  if (!files.length) return fail('לא הגיע קובץ');
  let total = 0;
  const parts = [];
  for (const f of files) {
    if (!OK_TYPES.includes(f.type)) return fail('אפשר PDF או תמונה (JPG, PNG)');
    total += f.size;
    if (total > MAX_BYTES) return fail('הקבצים גדולים מדי יחד (עד 4MB). נסו פחות עמודים.', 413);
    parts.push({ type: f.type, b64: Buffer.from(await f.arrayBuffer()).toString('base64') });
  }

  const { data: existing } = await supabase.from('equipment').select('id, category, name, quantity, catalog_group').order('name');
  try {
    const items = await readGearList(parts, existing || [], oidc);
    return Response.json({ items });
  } catch (e) {
    console.error('gear-import', e?.status, e?.message);
    if (e?.status === 429) return fail('יותר מדי ניסיונות בדקה האחרונה. חכו דקה ונסו שוב.', 429);
    // No Gemini key and the gateway refused (no credit / not enabled): same as "not set up yet".
    if (!process.env.GEMINI_API_KEY && [401, 402, 403].includes(e?.status)) return fail(OFF, 503);
    if (e?.status === 401 || e?.status === 403) return fail('המפתח לקריאת רשימות לא תקין או לא פעיל.', 502);
    return fail('לא הצלחתי לקרוא את הרשימה. נסו תמונה חדה יותר, או שוב בעוד רגע.', 502);
  }
}
