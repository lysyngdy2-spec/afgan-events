// Client rider lines -> warehouse gear. Pure functions, no network.
//
// analyze(lines, inventory, catalog): what each line asks for (exact model in the warehouse,
// a kind of gear, or nothing we know) and which warehouse items could stand in for it.
// allocate(analysis, inventory, choice): hands out real quantities line by line, so two lines
// can't both take the same 4 mics, and explains every substitution in plain Hebrew.

// Kinds of gear, most specific first. A line or a warehouse item belongs to the first kind
// whose pattern matches its name; otherwise to the kind of its catalog category/group.
export const KINDS = [
  { id: 'lctl', label: 'שליטה בתאורה', cat: 'תאורה', group: 'שליטה בתאורה', re: /grand\s?ma|\bma\s?[23]\b|ma2|ma3|קונסולת\s?תאורה|lighting\s?(?:console|desk)|avolites|chamsys|\bdmx\b|artnet|art-net|פיקוד/i },
  { id: 'play', label: 'מחשב / נגן', cat: 'מקורות ונגנים', group: null, re: /laptop|מחשב|ipad|playback|נגן|macbook|\bpc\b/i },
  { id: 'mstand', label: 'סטנד מיקרופון', cat: 'מיקרופונים', group: null, re: /סטנד\s?(?:ל?מיקרופון|מיק)|mic\s?stand|boom\s?stand/i },
  { id: 'stand', label: 'סטנד', cat: 'במות, טראסים ותלייה', group: null, re: /סטנד|\bstands?\b/i },
  { id: 'cable', label: 'כבלים ומתאמים', cat: 'חשמל וכבילה', group: null, re: /כבל|cable|מתאם|adapter|snake|מולטי/i },
  { id: 'fluid', label: 'נוזל', cat: 'תאורה', group: null, re: /נוזל|fluid|liquid/i },
  { id: 'tools', label: 'כלים', cat: 'קשר והפקה', group: null, re: /ארגז|toolbox|tools/i },
  { id: 'deco', label: 'גרילנדה / נורות', cat: 'תאורה', group: null, re: /גרילנד|garland|festoon|נורות/i },
  { id: 'lav', label: 'מיקרופון דש / מדונה', cat: 'מיקרופונים', group: 'דש ומדונה', re: /\bדש\b|מדונה|headset|head-?set|lavalier|\blav\b|lapel|madonna/i },
  { id: 'wmic', label: 'מיקרופון אלחוטי', cat: 'מיקרופונים', group: 'אלחוטיים', re: /אלחוט|wireless|\b(?:blx|slx|slxd|slx-d|ulx|ulxd|qlx|axient|ew\s?\d{3}|mipro|act-?\d)/i },
  { id: 'drum', label: 'מיקרופוני תופים', cat: 'מיקרופונים', group: 'סט תופים ובס', re: /drum\s?(?:kit|set|mic)|סט תופים|מיקרופוני תופים|beta\s?(?:91|52)|e\s?60[24]|\bkick\b|\bsnare\b|\btom\b|hi-?hat|overhead/i },
  { id: 'iem', label: 'אין-אר', cat: 'מוניטורים', group: null, re: /in-?\s?ear|\biem\b|אין\s?-?אר|p\d{1,2}t|psm\s?\d/i },
  { id: 'mon', label: 'מוניטור במה', cat: 'מוניטורים', group: null, re: /מוניטור|monitor|wedge|ווג׳?|side\s?fill/i },
  { id: 'sub', label: 'סאב', cat: 'סאבים', group: null, re: /סאב|\bsub(?:s|woofer)?\b|18"|18''|18”|18״|21"|21”/i },
  { id: 'line', label: 'ליין אריי', cat: 'רמקולים ומערכות', group: 'ליין אריי', re: /line\s?-?array|ליין\s?-?אר|ליין|\bhdl\b|\bkara\b|\bvera\b/i },
  { id: 'di', label: 'DI / סטייג׳ בוקס', cat: 'מיקסרים ושולחנות', group: 'סטייג׳ בוקס ורשת', re: /\bdi\b|di\s?-?box|דיאיי|stage\s?-?box|סטייג׳?\s?בוקס|\bs16\b|\bs32\b|\bdl16\b|\bdl32\b/i },
  { id: 'dj', label: 'ציוד DJ', cat: 'מיקסרים ושולחנות', group: 'DJ', re: /\bdj\b|דיג׳?יי|\bcdj|\bxdj|\bddj|\bdjm|controller|קונטרולר|פלטות|turntable/i },
  { id: 'mixer', label: 'מיקסר', cat: 'מיקסרים ושולחנות', group: 'דיגיטליים', re: /מיקסר|קונסולת\s?סאונד|שולחן\s?(?:סאונד|מיקס)|\bmixer\b|\bconsole\b|\bdesk\b|\bfoh\b|\bx32\b|\bm32\b|\bwing\b|\bsq-?\d|\bql\d|\bcl\d|\btf\d|\bdm[37]\b|dlive|avantis|digico|\bmr1[28]\b|\bxr1[268]\b|dl1608/i },
  { id: 'mic', label: 'מיקרופון חוטי', cat: 'מיקרופונים', group: 'חוטיים', re: /מיקרופו|\bmics?\b|microphone|\bsm\s?5[78]\b|\bbeta\s?5[78]|\be\s?(?:835|845|935|945)\b|condenser|קונדנסר/i },
  { id: 'par', label: 'פאר לד', cat: 'תאורה', group: 'פרים ופאר-לד', re: /\bpars?\b|פאר|פרים|wash\s?par/i },
  { id: 'strobe', label: 'סטרוב / בליינדר / לד בר', cat: 'תאורה', group: 'סטרובים, בליינדרים ולד בר', re: /strobe|סטרוב|blinder|בליינדר|led\s?bar|לד\s?בר|strip|פס\s?לד|atomic/i },
  { id: 'fog', label: 'מכונת ערפל / הייזר', cat: 'תאורה', group: 'לייזר ואפקטים מיוחדים', re: /fog|haze|hazer|smoke|ערפל|עשן|הייזר|low\s?fog/i },
  { id: 'fx', label: 'אפקט מיוחד', cat: 'תאורה', group: null, strict: true, re: /laser|לייזר|confetti|קונפטי|spark|ספארק|bubble|בועות|מאוורר|\bfan\b/i },
  { id: 'head', label: 'ראש נע', cat: 'תאורה', group: 'ראשים נעים', re: /moving|ראש(?:ים)?\s?נע|ראשים|\bbeam\b|\bspot\b|\bwash\b|\bzoom\b|\bsharpy|\bhybrid\b|ביים|ספוט/i },
  { id: 'light', label: 'תאורה', cat: 'תאורה', group: null, re: /תאור|light|גוף\s?תאורה|פרוז׳?קטור|follow\s?spot|פולו/i },
  { id: 'screen', label: 'מסך / מקרן', cat: 'מסכי לד ווידאו', group: null, apart: /\bled\b|לד|wall|קיר/i, re: /מסך|screen|led\s?wall|\bwall\b|projector|מקרן|טלוויזיה|\btv\b/i },
  { id: 'truss', label: 'טראס / עמוד', cat: 'במות, טראסים ותלייה', group: null, re: /truss|טראס|עמוד|wind-?up|וונדאפ|תלייה|במה|stage(?!\s?box)|riser|פלטת\s?בסיס/i },
  { id: 'power', label: 'חשמל', cat: 'חשמל וכבילה', group: null, re: /generator|גנרטור|power|חשמל|רובוט|distro/i },
  { id: 'comms', label: 'קשר', cat: 'קשר והפקה', group: null, re: /intercom|clear-?com|קלירקום|\bcomms?\b|קשר|walkie|ווקי/i },
  { id: 'spk', label: 'רמקול', cat: 'רמקולים ומערכות', group: 'ראשיים אקטיביים', re: /רמקול|speaker|\btops?\b|\bpa\b|\bmains?\b|ראשי|12"|15"|12”|15”|\bart\s?7\d\d|\bk1[02]\b/i },
];
const BY_ID = Object.fromEntries(KINDS.map((k) => [k.id, k]));
// Kind by catalog place, for names without a telling word ("TLA S18A" is a sub because it sits there).
const PLACE_DEFAULT = {
  'מיקסרים ושולחנות': 'mixer', 'רמקולים ומערכות': 'spk', 'סאבים': 'sub', 'מוניטורים': 'mon', 'מיקרופונים': 'mic',
  'מקורות ונגנים': 'play', 'תאורה': 'light', 'מסכי לד ווידאו': 'screen', 'במות, טראסים ותלייה': 'truss', 'חשמל וכבילה': 'power', 'קשר והפקה': 'comms',
};
const kindOfPlace = (cat, group) =>
  (group && KINDS.find((k) => k.cat === cat && k.group === group)) || BY_ID[PLACE_DEFAULT[cat]] || null;

const BRANDS = /^(?:shure|sennheiser|akg|audio-?technica|rcf|jbl|yamaha|behringer|midas|allen|heath|soundcraft|mackie|das|fbt|qsc|ev|electro-?voice|d&b|l-?acoustics|martin|robe|clay|paky|chauvet|adj|pioneer|denon|tla|soundking|mipro|sony|nexo|turbosound|alto|db|technologies|showtec|cameo|ayrton|elation|glp|sgm)$/i;
const GENERIC = new Set(['או', 'שווה', 'ערך', 'or', 'equivalent', 'similar', 'equal', 'with', 'and', 'the', 'for', 'של', 'עם', 'כולל', 'לפחות', 'at', 'least', 'min', 'new', 'model', 'דגם']);

export const norm = (s) => String(s || '').toLowerCase().replace(/[׳'`"”״]/g, '').replace(/[^a-z0-9א-ת]+/g, ' ').trim();
const compact = (s) => norm(s).replace(/ /g, '');
const tokens = (s) => norm(s).split(' ').filter((t) => t.length > 1 && !GENERIC.has(t));
// Model tokens hold a digit (SM58, 745, X32, M512A). "SM 58" and "SM-58" become "sm58".
const models = (s) => {
  const t = norm(s).split(' ');
  const out = new Set();
  for (let i = 0; i < t.length; i++) {
    if (/\d/.test(t[i]) && /[a-z]/.test(t[i])) out.add(t[i]);
    else if (/^\d{2,4}[a-z]?$/.test(t[i])) out.add(i && /^[a-z]{1,4}$/.test(t[i - 1]) ? t[i - 1] + t[i] : t[i]);
  }
  return out;
};

export function kindOf(name, cat, group) {
  const byWord = KINDS.find((k) => k.re.test(name));
  if (byWord) return byWord;
  return cat ? kindOfPlace(cat, group) : null;
}

// How well a warehouse item name fits a rider line. 0 = unrelated, 1 = it is that model.
function nameFit(line, item) {
  const lm = models(line), im = models(item.name);
  const lt = new Set(tokens(line)), it = tokens(item.name);
  const lc = compact(line);
  // Short numbers must match whole ("60" is not in "600"); letter+digit models may hide inside words.
  const sharedModels = [...im].filter((m) => lm.has(m) || (/[a-z]/.test(m) && m.length >= 3 && lc.includes(m)));
  if (im.size && sharedModels.length === im.size) {
    // Every model token of the item is in the line. Brand words must not contradict.
    const otherWords = it.filter((t) => !/\d/.test(t) && !BRANDS.test(t));
    const missingWords = otherWords.filter((t) => !lt.has(t) && !lc.includes(t));
    return missingWords.length ? 0.75 : 1;
  }
  if (!im.size && it.length && it.every((t) => lt.has(t) || lc.includes(t))) return it.length > 1 || it[0].length > 3 ? 0.9 : 0.6;
  const brand = it.some((t) => BRANDS.test(t) && lt.has(t));
  return (sharedModels.length ? 0.5 : 0) + (brand ? 0.15 : 0);
}

// Ranking stand-ins: same model number ("M32" ~ "X32", "Beta 58" ~ "SM58") beats same brand.
const digitsOf = (s) => new Set([...models(s)].map((m) => m.replace(/\D/g, '')).filter((d) => d.length >= 2));
function likeness(line, item) {
  const ld = digitsOf(line);
  const same = [...digitsOf(item.name)].some((d) => ld.has(d));
  const brand = tokens(item.name).some((t) => BRANDS.test(t) && tokens(line).includes(t));
  return (same ? 0.3 : 0) + (sharesWord(line, item.name) ? 0.2 : 0) + (brand ? 0.1 : 0);
}
function sharesWord(a, b) {
  const ta = new Set(tokens(a).filter((t) => !/\d/.test(t) && !BRANDS.test(t) && t.length > 2));
  return tokens(b).some((t) => ta.has(t));
}

let catalogIndex = null;
function catalogHit(text, catalog) {
  if (!catalog) return null;
  if (!catalogIndex) {
    catalogIndex = [];
    for (const c of catalog.categories) {
      const lists = c.groups ? c.groups.map((g) => [g.name, g.items]) : [[null, c.items || []]];
      for (const [group, items] of lists) for (const name of items) catalogIndex.push({ category: c.name, group, name });
    }
  }
  let best = null, score = 0.74;
  for (const x of catalogIndex) {
    const s = nameFit(text, x);
    if (s > score) { best = x; score = s; }
  }
  return best;
}

export function analyze(lines, inventory, catalog) {
  const inv = inventory.map((i) => ({ ...i, kind: kindOf(i.name, i.category, i.group)?.id || null }));
  return lines.map((line, idx) => {
    let exact = null, fit = 0;
    const said = KINDS.find((k) => k.re.test(line.text));
    for (const item of inv) {
      // "SM58 אלחוטי" is not the wired SM58: a kind word in the line overrules the name.
      const s = nameFit(line.text, item) * (said && item.kind && said.id !== item.kind ? 0.5 : 1);
      if (s > fit) { fit = s; exact = item; }
    }
    if (fit < 0.75) exact = null;
    const cat = exact ? null : catalogHit(line.text, catalog);
    const kind = exact ? (exact.kind && BY_ID[exact.kind]) || kindOf(line.text) : kindOf(line.text, cat?.category, cat?.group);
    // A line that names a model ("Midas M32") wants that model; one that only names a kind
    // ("4 מוניטורים") is happy with any monitor we have.
    const specific = !!exact || !!cat || [...models(line.text)].some((m) => !/^\d{1,2}$/.test(m));
    // Effects only stand in for each other when they share a word (confetti is not a fan),
    // and an LED wall is not a projection screen.
    const candidates = kind
      ? inv.filter((i) => i.id !== exact?.id && i.kind === kind.id && i.quantity > 0
        && (!kind.strict || sharesWord(line.text, i.name)) && (!kind.apart || kind.apart.test(line.text) === kind.apart.test(i.name)))
        .map((i) => ({ item: i, score: likeness(line.text, i) + (i.group && i.group === (cat?.group || kind.group) ? 0.1 : 0) }))
        .sort((a, b) => b.score - a.score || b.item.quantity - a.item.quantity)
        .map((c) => c.item)
      : [];
    return { idx, line, exact, kind, catalog: cat, specific, candidates };
  });
}

// choice: { [lineIdx]: itemId | 'none' } from the review screen. Missing = auto.
export function allocate(analysis, inventory, choice = {}) {
  const left = Object.fromEntries(inventory.map((i) => [i.id, i.quantity]));
  const results = analysis.map((a) => {
    const need = a.line.qty;
    const picks = [];
    const take = (item, sub) => {
      const n = Math.min(need - picks.reduce((t, p) => t + p.qty, 0), left[item.id] || 0);
      if (n > 0) { left[item.id] -= n; picks.push({ item, qty: n, sub }); }
    };
    const picked = choice[a.idx];
    if (picked === 'none') {
      // Leave it out on purpose.
    } else if (picked) {
      const item = inventory.find((i) => i.id === picked);
      if (item) take(item, item.id !== a.exact?.id);
    } else {
      if (a.exact) take(a.exact, false);
      // A kind-only line spreads over everything of that kind; a model line gets stand-ins.
      for (const c of a.candidates) take(c, a.specific);
    }
    const got = picks.reduce((t, p) => t + p.qty, 0);
    const missing = need - got;
    const subbed = picks.some((p) => p.sub);
    const status = picked === 'none' ? 'skipped' : !got ? 'none' : missing > 0 ? 'partial' : subbed ? 'sub' : 'ok';
    return { ...a, picks, missing, status, reason: explain(a, picks, missing, picked) };
  });
  return results;
}

const named = (a) => (a.exact?.name || a.catalog?.name.replace(/\s*\(גנרי\)/, '') || a.line.text);
function explain(a, picks, missing, picked) {
  const k = a.kind?.label;
  if (picked === 'none') return 'הוצא מהרשימה';
  if (picked) return missing > 0 ? `בחירה שלך. חסרים עוד ${missing}.` : 'בחירה שלך';
  const exactGot = picks.find((p) => !p.sub && p.item.id === a.exact?.id)?.qty || 0;
  const subs = picks.filter((p) => p.sub);
  const parts = [];
  if (!a.specific && picks.length) parts.push(`בקשה כללית ל${k || 'ציוד'}${picks.length > 1 ? ', חולק בין כמה דגמים' : ''}`);
  if (a.specific && subs.length) {
    if (a.exact) parts.push(`במחסן יש רק ${exactGot ? exactGot : 'אפס'} ${a.exact.name} פנויים`);
    else parts.push(`${named(a)} לא במחסן`);
    parts.push(`${subs.map((s) => s.item.name).join(' + ')} ${subs.length > 1 ? 'הם' : 'הוא'} ${k || 'ציוד מאותו סוג'} שיש לנו`);
  }
  if (missing > 0) {
    if (!picks.length) {
      if (a.exact || a.candidates.length) parts.push('כל מה שמתאים כבר נלקח בשורות קודמות');
      else if (a.specific) parts.push(`${named(a)} לא במחסן ואין לו חלופה`);
      else parts.push(a.kind ? `אין במחסן ${k}` : 'לא מצאתי במחסן משהו דומה');
    }
    else parts.push(`חסרים עוד ${missing}`);
  }
  return parts.join('. ');
}

// What goes into the event: warehouse lines merged, plus the lines we couldn't fill.
export function summarize(results) {
  const gear = new Map();
  for (const r of results) for (const p of r.picks) {
    const g = gear.get(p.item.id) || { category: p.item.category, name: p.item.name, quantity: 0 };
    g.quantity += p.qty;
    gear.set(p.item.id, g);
  }
  const subs = results.filter((r) => r.status === 'sub' || (r.status === 'partial' && r.picks.some((p) => p.sub)));
  const missing = results.filter((r) => r.missing > 0 && r.status !== 'skipped' && (r.kind || r.exact || r.line.explicit));
  const notes = [
    ...subs.map((r) => `• ${r.picks.filter((p) => p.sub).map((p) => p.item.name).join(' + ')} במקום ${named(r)}`),
    missing.length ? `• חסר במחסן: ${missing.map((r) => `${named(r)} ×${r.missing}`).join(', ')}` : null,
  ].filter(Boolean);
  return {
    items: [...gear.values()],
    missing: missing.map((r) => ({ category: '', name: named(r), quantity: r.missing })),
    notes,
  };
}
