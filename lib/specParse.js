// Text of a client's rider (pasted, from a PDF or from OCR) -> gear lines.
// parseGearLines(text) -> [{ qty, text, raw }]. Pure, no DOM, works on server and phone.
//
// Handles the shapes riders come in: "2x SM58", "SM58 x2", "SM58 - 2", "4 יח' ...",
// "זוג רמקולים", table rows "SM58 | 2", bullets and "1." numbering, WhatsApp lists
// separated by commas, and input lists ("1 Kick Beta91", "2 Snare SM57"...) where the
// leading number is a channel, not a quantity.

const WORDS = {
  'אחד': 1, 'אחת': 1, 'שני': 2, 'שתי': 2, 'שניים': 2, 'שתיים': 2, 'זוג': 2, 'זוגות': 2,
  'שלושה': 3, 'שלוש': 3, 'ארבעה': 4, 'ארבע': 4, 'חמישה': 5, 'חמש': 5, 'שישה': 6, 'שש': 6,
  'שבעה': 7, 'שבע': 7, 'שמונה': 8, 'תשעה': 9, 'תשע': 9, 'עשרה': 10, 'עשר': 10,
  'one': 1, 'two': 2, 'pair': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'eight': 8, 'ten': 10,
};
const UNIT = String.raw`(?:pcs?|pieces?|units?|יח(?:'|׳|ידות|ידה)?|יחי?'?)`;
const INCH = /^\s*(?:"|''|”|״|inch|אינץ)/i;

// Lines that are never gear: contacts, dates, headings.
const NOISE = [
  /@|https?:\/\/|www\./i,
  /(?:^|\s)0\d{1,2}[-\s]?\d{7}\b|\+972/,
  /^\s*(?:טל(?:פון)?|נייד|phone|tel|email|מייל|contact|איש קשר|תאריך|date|כתובת|address|שעה|time)\s*[:：]/i,
  /^\s*(?:מפרט(?: טכני)?|rider|technical rider|tech rider|ציוד(?: נדרש)?|equipment(?: list)?|רשימת ציוד|sound|lights?|תאורה|הגברה|סאונד)\s*[:：]?\s*$/i,
  /^\s*(?:ch|channel|ערוץ|input|#|no\.?)\s*[|:]?\s*(?:instrument|source|כלי|mic|מיקרופון)?\s*[|:]?\s*$/i,
];

const clean = (s) => s
  .replace(/[\u200e\u200f\u202a-\u202e]/g, ' ')
  .replace(/\t/g, ' | ')
  .replace(/^\s*(?:[-–—•●▪◦·*>✓✔☐☑□■]+|\(?[a-zא-ת]\)|\d{1,2}[.)](?!\d))\s*/i, '')
  .replace(/\s+/g, ' ')
  .trim();

function pullQty(s) {
  let m;
  // Table row: a cell that is only a number. "SM58 | 2 | vocal"
  if (s.includes('|')) {
    const cells = s.split('|').map((c) => c.trim()).filter(Boolean);
    const qi = cells.findIndex((c) => /^(?:x|×)?\s*\d{1,3}\s*(?:x|×)?$/i.test(c) && Number(c.replace(/\D/g, '')) > 0);
    if (qi >= 0 && cells.length > 1) {
      const qty = Number(cells[qi].replace(/\D/g, ''));
      return { qty, text: cells.filter((_, i) => i !== qi).join(' '), lead: qi === 0 };
    }
    s = cells.join(' ');
  }
  // Leading: "2x SM58", "2 x SM58", "2 SM58", "2 יח' SM58", "4 מיקרופונים"
  if ((m = s.match(new RegExp(String.raw`^(\d{1,3})\s*(?:(?:x|×|\*)\s*|${UNIT}\s+|\s)(.+)$`, 'i'))) && !INCH.test(s.slice(m[1].length))) {
    return { qty: Number(m[1]), text: m[2], lead: true };
  }
  // Trailing: "SM58 x2", "SM58 ×2", "SM58 - 2", "SM58 (2)", "SM58 2 יח'", "SM58: 2"
  if ((m = s.match(new RegExp(String.raw`^(.+?)(?:\s+(?:x|X)\s+(\d{1,3})|\s+x([1-9]|1\d|2[0-4])|\s*[×*]\s*(\d{1,3})|(?:\s+[-–=]|\s*:)\s*(\d{1,3})(?:\s*${UNIT})?|\s*\((\d{1,3})(?:\s*${UNIT})?\)|\s(\d{1,3})\s*${UNIT})\s*$`, 'i')))) {
    return { qty: Number(m[2] || m[3] || m[4] || m[5] || m[6] || m[7]), text: m[1] };
  }
  // "כמות: 4" / "qty 4" anywhere
  if ((m = s.match(/^(.*?)\s*(?:כמות|qty|quantity)\s*[:\-]?\s*(\d{1,3})(.*)$/i))) {
    return { qty: Number(m[2]), text: `${m[1]} ${m[3]}` };
  }
  // Number words: "זוג רמקולים", "שני מוניטורים", "two wedges"
  if ((m = s.match(/^(\S+)\s+(.+)$/)) && WORDS[m[1].toLowerCase()]) {
    return { qty: WORDS[m[1].toLowerCase()], text: m[2] };
  }
  return { qty: null, text: s };
}

export function parseGearLines(input) {
  const out = [];
  const rows = String(input || '').split(/\r?\n|;/);
  for (const row of rows) {
    // A WhatsApp-style line "2 סאבים, 4 רמקולים, מיקסר" holds several items.
    const parts = row.split(/,|،|\s\+\s|\s\/\s(?=\d)/).map(clean).filter(Boolean);
    for (const raw of parts) {
      if (raw.length < 2 || raw.length > 160 || NOISE.some((r) => r.test(raw))) continue;
      if (!/[a-zA-Zא-ת]/.test(raw)) continue;
      const { qty, text, lead } = pullQty(raw);
      const t = text.replace(/^[\s|:\-–]+|[\s|:\-–]+$/g, '').replace(/\s+/g, ' ');
      if (!/[a-zA-Zא-ת]{2}|[a-zA-Z]\d/.test(t)) continue;
      out.push({ qty: qty && qty < 500 ? qty : 1, explicit: !!qty, lead: !!lead, text: t, raw });
    }
  }
  // A quantity column read by OCR or copied from a table arrives as a bare number at the end
  // ("Shure SM58 3"). Alone that's ambiguous ("RCF HDL 6" is a model), so only when at least
  // three lines, and most lines without a quantity, end that way.
  const bare = out.filter((l) => !l.explicit && /\s\d{1,2}$/.test(l.text));
  if (bare.length >= 3 && bare.length * 2 >= out.filter((l) => !l.explicit).length) {
    for (const l of bare) {
      const m = l.text.match(/^(.*\S)\s(\d{1,2})$/);
      if (m && Number(m[2]) > 0 && /[a-zA-Zא-ת]/.test(m[1])) { l.qty = Number(m[2]); l.text = m[1]; l.explicit = true; }
    }
  }
  // Input list: four or more lines in a row numbered 1,2,3... are channels, one mic each.
  for (let i = 0; i < out.length; i++) {
    let j = i;
    while (j + 1 < out.length && out[j].lead && out[j + 1].lead && out[j + 1].qty === out[j].qty + 1) j++;
    if (j - i >= 3) for (let k = i; k <= j; k++) { out[k].qty = 1; out[k].explicit = false; out[k].channel = true; }
    i = j;
  }
  return out.map(({ qty, text, raw, explicit, channel }) => ({ qty, text, raw, explicit, ...(channel ? { channel } : {}) }));
}
