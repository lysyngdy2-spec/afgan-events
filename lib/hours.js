// Work hours: pure helpers, used on the server, on the phone and in the export.
export const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

// Minutes between two times. An end before the start is the next morning (17:00-02:00 = 9 hours).
export function minutesBetween(start, end) {
  if (!start || !end) return 0;
  const d = mins(end) - mins(start);
  return d > 0 ? d : d + 1440;
}

export const hoursNumber = (minutes) => Math.round((minutes / 60) * 100) / 100;
export function hoursText(minutes) {
  const h = hoursNumber(minutes);
  return h === 1 ? 'שעה אחת' : `${h.toLocaleString('he-IL')} שעות`;
}

// 07:00 -> 7:00, the way people write it.
export const clock = (t) => (t ? t.slice(0, 5).replace(/^0/, '') : '');
export const dayMonth = (d) => `${Number(d.slice(8, 10))}.${Number(d.slice(5, 7))}`;

export const isMonth = (m) => typeof m === 'string' && /^20\d{2}-(0[1-9]|1[0-2])$/.test(m);
export function shiftMonth(month, by) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
}
export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('he-IL', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export const sumMinutes = (rows) => rows.reduce((t, r) => t + minutesBetween(r.start, r.end), 0);
export const reportTitle = (name, month) => `שעות עבודה ${name} ${monthLabel(month)}`;
