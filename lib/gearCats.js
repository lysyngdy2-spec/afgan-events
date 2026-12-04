// The gear list, as the crew thinks about it: 3 categories, each with its own sub-categories.
// This is the only grouping people see when they pick gear for an event.
// Each warehouse row has a `section` (one of the sub ids below). Rows without one
// (older rows, or rows added by code that doesn't set it) are placed by sectionOf().

export const CATS = [
  {
    id: 'sound', name: 'הגברה',
    subs: [
      { id: 'sound.speakers', name: 'רמקולים', hint: 'כולל סאבים ומוניטורים' },
      { id: 'sound.amps', name: 'מגברים ופרוססורים' },
      { id: 'sound.consoles', name: 'קונסולות' },
      { id: 'sound.mics', name: 'מיקרופונים ואלחוט' },
      { id: 'sound.cables', name: 'כבלים ואביזרים' },
    ],
  },
  {
    id: 'light', name: 'תאורה',
    subs: [
      { id: 'light.fixtures', name: 'פנסים', hint: 'ראשים נעים, פנסים סטטיים, אפקטים' },
      { id: 'light.control', name: 'קונסולות ושליטה' },
      { id: 'light.structure', name: 'קונסטרוקציה', hint: 'טראסים, מנועים, מעמדים' },
      { id: 'light.power', name: 'חשמל', hint: 'לוחות, כבלי הזנה, גנרטורים' },
      { id: 'light.cables', name: 'כבלים ואביזרים' },
    ],
  },
  {
    id: 'video', name: 'וידאו',
    subs: [
      { id: 'video.screens', name: 'מסכים', hint: 'LED, טלוויזיות, מקרנים' },
      { id: 'video.sources', name: 'מקורות', hint: 'מצלמות, מחשבים, שרתי מדיה' },
      { id: 'video.mixers', name: 'מיקסרים ובקרים' },
      { id: 'video.cables', name: 'כבלים ואביזרים' },
    ],
  },
];

export const SUBS = Object.fromEntries(CATS.flatMap((c) => c.subs.map((s) => [s.id, { ...s, cat: c.id }])));
export const CAT_OF = (section) => SUBS[section]?.cat || 'sound';
export const isSection = (s) => typeof s === 'string' && s in SUBS;

const has = (re, s) => re.test(s || '');
// Groups that only exist for the gear types added with this list (lib/setMap.js GEAR_TYPES).
const BY_GROUP = {
  'כבלי סאונד': 'sound.cables', 'חשמל': 'light.power', 'כבלי תאורה': 'light.cables',
  'מקורות וידאו': 'video.sources', 'מיקסרים ובקרים': 'video.mixers', 'כבלי וידאו': 'video.cables',
};
const STAND = /סטנד|stand|מעמד/i;

// Where a warehouse row belongs. Order matters: the specific checks come first.
export function sectionOf({ section, category, group, catalog_group, name = '' }) {
  if (isSection(section)) return section;
  const g = group ?? catalog_group ?? '';
  const n = String(name);
  if (BY_GROUP[g]) return BY_GROUP[g];
  if (has(/^DI$|DI ?box|דיאיי/i, n)) return 'sound.cables';
  if (has(/DMX/i, n) && has(/כבל|cable/i, n)) return 'light.cables';

  switch (category) {
    case 'רמקולים ומערכות':
      if (has(/חשמל|power/i, n)) return 'light.power';
      if (has(/כבל|cable|speakon/i, n) || STAND.test(n)) return 'sound.cables';
      if (g === 'פסיביים ומגברים' && !has(/רמקול|speaker/i, n)) return 'sound.amps';
      if (has(/מגבר|amp\b|crown|powersoft|lab\.?gruppen|camco|pld|dsp|מעבד|processor/i, n)) return 'sound.amps';
      return 'sound.speakers';
    case 'סאבים':
      return 'sound.speakers';
    case 'מוניטורים':
      return has(/in-?ear|אין.?אוזן|iem/i, n) ? 'sound.mics' : 'sound.speakers';
    case 'מיקרופונים':
      if (STAND.test(n) || has(/ראוטר|ראוטאר|router/i, n)) return 'sound.cables';
      if (has(/אייפד|ipad|מחשב|laptop/i, n)) return 'sound.consoles';
      return 'sound.mics';
    case 'מיקסרים ושולחנות':
      return 'sound.consoles';
    case 'מקורות ונגנים':
      if (has(/תאורה|light/i, n)) return 'light.control';
      if (has(/מסך|לד|led|וידאו|video|vj|resolume|מדיה/i, n)) return 'video.sources';
      return 'sound.consoles';
    case 'תאורה':
      if (g === 'שליטה בתאורה' || has(/dmx|artnet|grandma|ma2|ma3|avolites|chamsys|פיקוד|שולחן תאורה/i, n)) return 'light.control';
      if (has(/כבל|cable/i, n)) return 'light.cables';
      return 'light.fixtures';
    case 'מסכי לד ווידאו':
      if (has(/כבל|cable|sdi|hdmi/i, n) || STAND.test(n)) return 'video.cables';
      if (has(/novastar|בקר|מעבד|barco|atem|מערבל|switcher|mixer|מיקסר|vx\d|mctrl/i, n)) return 'video.mixers';
      if (has(/מצלמה|camera|ptz|resolume|מחשב|laptop|media|מדיה|שרת|server|vj/i, n)) return 'video.sources';
      return 'video.screens';
    case 'במות, טראסים ותלייה':
      if (has(/רמקול|speaker|מיקרופון|mic|rcf|sk\b/i, n)) return 'sound.cables';
      return 'light.structure';
    case 'חשמל וכבילה':
      if (has(/dmx/i, n)) return 'light.cables';
      if (has(/xlr|speakon|מולטיקור|multicore|snake|תוף|רשת|cat ?\d|ethercon|קופסא|stage ?box|מתאמ/i, n)) return 'sound.cables';
      if (has(/גנרטור|לוח|רובוט|מפצל|ups|חשמל|power|פאוורקון|תלת|32a|63a|kva/i, n)) return 'light.power';
      return 'sound.cables';
    case 'קשר והפקה':
      if (has(/טלפרומפטר|prompter/i, n)) return 'video.sources';
      if (has(/ארגז|כלים|tool|שעון|טיימר|timer/i, n)) return 'sound.cables';
      return 'sound.mics';
    default:
      return 'sound.cables';
  }
}
