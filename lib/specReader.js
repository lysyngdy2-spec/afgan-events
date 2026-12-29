// A client's rider file -> plain text, in the browser. Pair with parseGearLines().
// readSpecFile(file, onProgress) -> Promise<string>
//
// PDF with a text layer: read directly with pdf.js (free, instant).
// Photo or scanned PDF: first the app's Gemini reader (/api/gear-import, same key as the
// warehouse list import). If that isn't available (not set up, not admin, offline), free OCR
// with tesseract.js runs on the phone (Hebrew + English, slower, rougher).
// pdf.js and tesseract load from jsDelivr only when a file needs them, so the app stays light.

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build';
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

let pdfjsP = null;
const pdfjs = () => (pdfjsP ||= import(/* webpackIgnore: true */ `${PDFJS}/pdf.min.mjs`).then((m) => {
  m.GlobalWorkerOptions.workerSrc = `${PDFJS}/pdf.worker.min.mjs`;
  return m;
}).catch((e) => { pdfjsP = null; throw e; }));

let tessP = null;
const tesseract = () => (tessP ||= new Promise((resolve, reject) => {
  if (window.Tesseract) return resolve(window.Tesseract);
  const s = document.createElement('script');
  s.src = TESS; s.async = true;
  s.onload = () => resolve(window.Tesseract);
  s.onerror = () => { tessP = null; reject(new Error('ocr')); };
  document.head.appendChild(s);
}));

const isPdf = (f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '');
const isText = (f) => /^text\//.test(f.type) || /\.(txt|csv|md)$/i.test(f.name || '');

// Rebuild lines from pdf.js text pieces. Wide gaps inside a line are table cells -> " | ".
function pageText(items) {
  let out = '', prev = null;
  for (const it of items) {
    if (!('str' in it)) continue;
    const [, , , h, x, y] = it.transform;
    const w = it.width || 0;
    if (prev && Math.abs(y - prev.y) > Math.max(2, Math.abs(h || prev.h) * 0.5)) out += '\n';
    else if (prev) {
      const gap = Math.max(x - (prev.x + prev.w), prev.x - (x + w));
      out += gap > Math.max(6, Math.abs(h || prev.h) * 0.6) ? ' | ' : gap > 1.5 && !out.endsWith(' ') && !it.str.startsWith(' ') ? ' ' : '';
    }
    out += it.str;
    if (it.hasEOL) { out += '\n'; prev = null; continue; }
    prev = { x, y, w, h };
  }
  return out;
}

async function pdfText(file, onProgress) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= Math.min(doc.numPages, 15); i++) {
    onProgress?.({ step: 'pdf', page: i, pages: doc.numPages });
    const page = await doc.getPage(i);
    pages.push(pageText((await page.getTextContent()).items));
  }
  return { doc, text: pages.join('\n') };
}

// Phone photos are 12 MP; 2000 px on the long side is plenty for text and keeps uploads small.
export async function shrink(source, max = 2000) {
  const bmp = source instanceof Blob ? await createImageBitmap(source) : source;
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85));
}

async function pdfPagesAsImages(doc, max = 3) {
  const out = [];
  for (let i = 1; i <= Math.min(doc.numPages, max); i++) {
    const page = await doc.getPage(i);
    const vp = page.getViewport({ scale: 2 });
    const c = document.createElement('canvas');
    c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    out.push(await shrink(c));
  }
  return out;
}

// The app's AI reader. null = not available here, fall back to OCR.
async function aiRead(blobs, onProgress) {
  onProgress?.({ step: 'ai' });
  const form = new FormData();
  blobs.forEach((b, i) => form.append('file', b, b.name || `page-${i + 1}.${b.type === 'application/pdf' ? 'pdf' : 'jpg'}`));
  try {
    const res = await fetch('/api/gear-import', { method: 'POST', body: form });
    if (!res.ok) return null;
    const { items } = await res.json();
    if (!Array.isArray(items)) return null;
    return items.map((x) => `${Math.max(1, Number(x.quantity) || 1)} x ${String(x.written || x.name || '').replace(/\s+/g, ' ')}`).join('\n');
  } catch { return null; }
}

async function ocr(blobs, onProgress) {
  const T = await tesseract();
  let page = 0;
  const worker = await T.createWorker(['heb', 'eng'], 1, {
    logger: (m) => m.status === 'recognizing text' && onProgress?.({ step: 'ocr', page, pages: blobs.length, progress: m.progress }),
  });
  try {
    // tesseract.js defaults to "one block of text", which drops most of a table. Auto layout reads riders.
    await worker.setParameters({ tessedit_pageseg_mode: '3' });
    const out = [];
    for (const b of blobs) { page++; out.push((await worker.recognize(b)).data.text); }
    return out.join('\n');
  } finally { worker.terminate(); }
}

export async function readSpecFile(file, onProgress) {
  if (isText(file)) return file.text();
  if (isPdf(file)) {
    const { doc, text } = await pdfText(file, onProgress);
    if (text.replace(/\s/g, '').length > 30) return text;
    // A scan: no text inside, only pictures of pages.
    const viaAi = file.size < 4 * 1024 * 1024 && await aiRead([file], onProgress);
    if (viaAi) return viaAi;
    onProgress?.({ step: 'render' });
    return ocr(await pdfPagesAsImages(doc), onProgress);
  }
  if (/^image\//.test(file.type) || /\.(jpe?g|png|webp|heic)$/i.test(file.name || '')) {
    const img = await shrink(file);
    return (await aiRead([img], onProgress)) || ocr([img], onProgress);
  }
  throw new Error('סוג קובץ לא נתמך. אפשר PDF, תמונה או טקסט.');
}
