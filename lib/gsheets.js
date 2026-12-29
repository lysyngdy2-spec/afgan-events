'use client';
// Creates the hours table as a real Google Sheet in the manager's own Drive. Runs in the browser
// with a short-lived token he approves. Scope drive.file: the app can touch only files it made.
import { GOOGLE_CLIENT_ID, REDIRECT } from './gcal';
import { minutesBetween, hoursNumber } from './hours';

const KEY = 'gsheets_token';
const PENDING = 'gsheets_pending';
const HEADS = ['תאריך', 'אירוע', 'משעה', 'עד שעה', 'סה״כ שעות'];

export function sheetsToken() {
  try {
    const t = JSON.parse(localStorage.getItem(KEY) || 'null');
    return t && t.exp > Date.now() + 60000 ? t.token : null;
  } catch { return null; }
}

// Full-page trip to Google (popups don't return to an installed app). Lands on /gcal, the address
// already registered with Google, which sends the person back to `back` with ?export=1.
export function authorizeSheets(email, back) {
  const state = `sheets-${crypto.randomUUID()}`;
  try { localStorage.setItem(PENDING, JSON.stringify({ state, back })); } catch {}
  const q = new URLSearchParams({
    client_id: GOOGLE_CLIENT_ID, redirect_uri: REDIRECT, response_type: 'token',
    scope: 'https://www.googleapis.com/auth/drive.file', state,
  });
  if (email) q.set('login_hint', email);
  window.location.assign(`https://accounts.google.com/o/oauth2/v2/auth?${q}`);
}

// On /gcal: null if this trip wasn't ours, otherwise the page to go back to.
export function readSheetsAnswer() {
  const h = new URLSearchParams(window.location.hash.slice(1) || window.location.search);
  const state = h.get('state') || '';
  if (!state.startsWith('sheets-')) return null;
  let p = null;
  try { p = JSON.parse(localStorage.getItem(PENDING) || 'null'); localStorage.removeItem(PENDING); } catch {}
  window.history.replaceState(null, '', window.location.pathname);
  if (p?.state !== state || !/^\/hours\/team\/[0-9a-f-]{36}\?m=\d{4}-\d{2}$/i.test(p.back)) return '/hours/team';
  const token = h.get('access_token');
  if (token) try { localStorage.setItem(KEY, JSON.stringify({ token, exp: Date.now() + (Number(h.get('expires_in')) || 3000) * 1000 })); } catch {}
  return `${p.back}&export=${token ? 1 : 0}`;
}

const dayNumber = (d) => Date.parse(`${d}T00:00:00Z`) / 864e5 + 25569; // days since 30.12.1899, how Sheets counts
const timeNumber = (t) => minutesBetween('00:00', t) % 1440 / 1440;

// The request body, kept apart from the sending so it can be checked on its own.
export function sheetBody(title, rows) {
  const line = { style: 'SOLID', color: { red: 0.85, green: 0.86, blue: 0.85 } };
  const cell = (v, f = {}) => ({
    userEnteredValue: typeof v === 'number' ? { numberValue: v } : v?.startsWith?.('=SUM(') ? { formulaValue: v } : { stringValue: v },
    userEnteredFormat: { horizontalAlignment: 'RIGHT', verticalAlignment: 'MIDDLE', textFormat: { fontSize: 11 }, ...f },
  });
  const bold = { textFormat: { fontSize: 11, bold: true } };
  const fmt = (type, pattern) => ({ numberFormat: { type, pattern }, borders: { bottom: line } });
  const row = { borders: { bottom: line } };
  const head = { ...bold, backgroundColor: { red: 0.996, green: 0.91, blue: 0.267 } };
  const text = (v, f) => { const c = cell('', f); c.userEnteredValue = { stringValue: v }; return c; }; // an event name is never a formula
  const data = [
    [cell(title, { textFormat: { fontSize: 16, bold: true } })],
    HEADS.map((h) => cell(h, head)),
    ...rows.map((r) => [
      cell(dayNumber(r.date), fmt('DATE', 'd.m.yyyy')),
      text(r.title, row),
      ...(r.start
        ? [cell(timeNumber(r.start), fmt('TIME', 'h:mm')), cell(timeNumber(r.end), fmt('TIME', 'h:mm')), cell(hoursNumber(minutesBetween(r.start, r.end)), fmt('NUMBER', '0.##'))]
        : [cell('לא נרשם', row), cell('', row), cell('', row)]),
    ]),
    [cell('סה״כ שעות החודש', bold), cell('', bold), cell('', bold), cell('', bold), cell(`=SUM(E3:E${rows.length + 2})`, { ...bold, numberFormat: { type: 'NUMBER', pattern: '0.##' } })],
  ];
  const last = rows.length + 2;
  const widths = [110, 260, 90, 90, 110];
  return {
    properties: { title },
    sheets: [{
      properties: { sheetId: 0, title: 'שעות עבודה', rightToLeft: true, gridProperties: { rowCount: last + 1, columnCount: 5, frozenRowCount: 2, hideGridlines: true } },
      data: [{
        startRow: 0, startColumn: 0,
        rowData: data.map((values) => ({ values })),
        rowMetadata: data.map((_, i) => ({ pixelSize: i ? 32 : 48 })),
        columnMetadata: widths.map((pixelSize) => ({ pixelSize })),
      }],
      merges: [
        { sheetId: 0, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 5 },
        { sheetId: 0, startRowIndex: last, endRowIndex: last + 1, startColumnIndex: 0, endColumnIndex: 4 },
      ],
    }],
  };
}

export async function createSheet(token, title, rows) {
  try {
    const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets?fields=spreadsheetUrl', {
      method: 'POST', signal: AbortSignal.timeout(15000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(sheetBody(title, rows)),
    });
    if (res.status === 401) localStorage.removeItem(KEY);
    if (!res.ok) {
      const why = await res.text();
      console.error('sheets', res.status, why);
      // The Google Sheets API isn't switched on in the app's Google Cloud project (or was a minute ago).
      return { off: /SERVICE_DISABLED|has not been used in project/.test(why) };
    }
    const url = (await res.json()).spreadsheetUrl;
    return /^https:\/\/docs\.google\.com\//.test(url || '') ? { url } : {};
  } catch { return {}; }
}

// Way out when Google refuses: the same table as a file, through the phone's share sheet or a download.
export async function saveCsv(title, rows) {
  const q = (v) => `"${String(v).replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"`;
  const lines = [
    HEADS, ...rows.map((r) => [r.date, r.title, r.start || 'לא נרשם', r.end, r.start ? hoursNumber(minutesBetween(r.start, r.end)) : '']),
    ['סה״כ שעות החודש', '', '', '', hoursNumber(rows.reduce((t, r) => t + minutesBetween(r.start, r.end), 0))],
  ];
  const file = new File(['\ufeff' + lines.map((l) => l.map(q).join(',')).join('\r\n')], `${title}.csv`, { type: 'text/csv' });
  if (/iphone|ipad|android/i.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); } catch {}
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
