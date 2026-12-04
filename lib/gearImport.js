import { GEAR_TYPES } from './setMap';
import { CATS, SUBS } from './gearCats';

// Reads a whole gear list (PDF, or photos of a printed / handwritten page) with a vision model
// and returns clean lines. Two ways in, whichever is set up:
//   1. GEMINI_API_KEY  (free key from Google AI Studio)  -> Gemini API directly
//   2. Vercel AI Gateway (AI_GATEWAY_API_KEY, or the deployment's own OIDC token) -> Gemini via the gateway
// Nothing is saved here; the person reviews the lines first.

const GEMINI_MODELS = [process.env.GEMINI_MODEL, 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean);
const GATEWAY_MODEL = process.env.GEAR_IMPORT_GATEWAY_MODEL || 'google/gemini-3-flash';

export const hasVision = (oidc) => Boolean(process.env.GEMINI_API_KEY || process.env.AI_GATEWAY_API_KEY || oidc || process.env.VERCEL_OIDC_TOKEN);

function prompt(existing) {
  const types = GEAR_TYPES.map((t) => `${t.id} = ${CATS.find((c) => c.id === SUBS[t.sub].cat).name} > ${SUBS[t.sub].name}${SUBS[t.sub].hint ? ` (${SUBS[t.sub].hint})` : ''} > ${t.label}`).join('\n');
  const have = existing.length
    ? existing.map((e, i) => `${i}: ${e.name}`).join('\n')
    : '(empty)';
  return `You read equipment lists of an Israeli sound and lighting rental company (Hebrew and English mixed, printed, typed or handwritten).
Extract EVERY piece of gear in the attached document(s). Several files are pages of one list.

For each line return:
- name: the model / item name as written (keep the brand and model, Latin letters stay Latin, Hebrew stays Hebrew). Fix only obvious OCR noise. Max 80 chars. Do not include the quantity in the name.
- quantity: whole number of units. Formats like "4x", "x4", "4 יח'", "4 יח", "כמות: 4", a number column, or a number before/after the name. If no quantity is written, use 1.
- type: one id from this list, the closest fit:
${types}
- existing: if the line is clearly the SAME model as one of the items already in the warehouse below (e.g. "RCF 715" = "RCF ART 715-A MK5", "SM58" = "Shure SM58"), its number. Otherwise null. Never guess between two similar models.

Warehouse today:
${have}

Rules:
- Skip headings, totals, dates, prices, phone numbers, page numbers, event names, crew names and empty checkbox marks.
- If the same item appears twice, return it once with the quantities added together.
- If a page is unreadable or holds no gear, return an empty list.

Answer with JSON only, no prose: {"items":[{"name":"...","quantity":1,"type":"top","existing":null}]}`;
}

function parse(text) {
  if (!text) return [];
  const raw = String(text).replace(/^```(?:json)?/m, '').replace(/```\s*$/m, '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end < start) return [];
  try {
    const j = JSON.parse(raw.slice(start, end + 1));
    return Array.isArray(j.items) ? j.items : [];
  } catch { return []; }
}

const schema = {
  type: 'OBJECT',
  properties: {
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          quantity: { type: 'INTEGER' },
          type: { type: 'STRING', enum: GEAR_TYPES.map((t) => t.id) },
          existing: { type: 'INTEGER', nullable: true },
        },
        required: ['name', 'quantity', 'type'],
      },
    },
  },
  required: ['items'],
};

async function viaGemini(files, text) {
  let lastErr = '';
  for (const model of GEMINI_MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text }, ...files.map((f) => ({ inline_data: { mime_type: f.type, data: f.b64 } }))] }],
        generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: schema },
      }),
    });
    if (res.status === 404) { lastErr = `model ${model} not found`; continue; }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(j?.error?.message || `Gemini ${res.status}`), { status: res.status });
    return parse((j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join(''));
  }
  throw new Error(lastErr || 'no Gemini model');
}

async function viaGateway(files, text, oidc) {
  const key = process.env.AI_GATEWAY_API_KEY || oidc || process.env.VERCEL_OIDC_TOKEN;
  const res = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: GATEWAY_MODEL,
      temperature: 0,
      messages: [{
        role: 'user',
        content: [
          { type: 'text', text },
          ...files.map((f, i) => (f.type === 'application/pdf'
            ? { type: 'file', file: { filename: `list-${i + 1}.pdf`, file_data: `data:application/pdf;base64,${f.b64}` } }
            : { type: 'image_url', image_url: { url: `data:${f.type};base64,${f.b64}` } })),
        ],
      }],
    }),
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(j?.error?.message || `Gateway ${res.status}`), { status: res.status });
  return parse(j.choices?.[0]?.message?.content);
}

// Loose key for matching names: case, spaces and punctuation don't matter.
export const looseKey = (s) => String(s || '').toLowerCase().replace(/["'`׳״\-_.,/\\()[\]\s]+/g, '');

// files: [{ type, b64 }]; existing: [{ id, name, category, quantity, catalog_group }]
export async function readGearList(files, existing, oidc) {
  const text = prompt(existing);
  const raw = process.env.GEMINI_API_KEY ? await viaGemini(files, text) : await viaGateway(files, text, oidc);
  const byKey = new Map(existing.map((e) => [looseKey(e.name), e]));
  const out = new Map();
  for (const r of raw) {
    const name = String(r?.name || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (!name) continue;
    const quantity = Math.max(1, Math.min(999, Math.round(Number(r.quantity) || 1)));
    const type = GEAR_TYPES.some((t) => t.id === r.type) ? r.type : 'power';
    const idx = Number.isInteger(r.existing) ? r.existing : null;
    const match = (idx !== null && existing[idx]) || byKey.get(looseKey(name)) || null;
    const k = match ? `id:${match.id}` : `n:${looseKey(name)}`;
    const prev = out.get(k);
    if (prev) { prev.quantity = Math.min(999, prev.quantity + quantity); continue; }
    out.set(k, {
      name: match ? match.name : name,
      written: name,
      quantity,
      type,
      match: match ? { id: match.id, name: match.name, quantity: match.quantity } : null,
    });
  }
  return [...out.values()];
}
