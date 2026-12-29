'use client';
import { supabaseBrowser } from './supabase-browser';
import { withTimeout } from './withTimeout';
import { SPEC_BUCKET as BUCKET } from './eventSpec';

// The event's own spec file (PDF or a picture of one). Kept as it is: nothing is read from it.
const MAX = 15 * 1024 * 1024;
const EXT = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

// Uploads and returns { file_path, file_name }. Throws an Error with a message for the person.
export async function uploadSpec(file) {
  const file_name = (file.name || 'מפרט').slice(0, 200);
  let blob = file;
  let type = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '');
  if (type !== 'application/pdf') {
    if (!/^image\//.test(type)) throw new Error('אפשר להוסיף PDF או תמונה.');
    // Phone photos are 3-12 MB (and may be HEIC). A smaller JPEG opens fast at the venue.
    try {
      const { shrink } = await import('./specReader');
      blob = await shrink(file); type = 'image/jpeg';
    } catch { /* keep the original if the phone can't redraw it */ }
  }
  if (!blob || !EXT[type]) throw new Error('סוג הקובץ לא נתמך. אפשר PDF או תמונה.');
  if (blob.size > MAX) throw new Error('הקובץ גדול מדי. אפשר עד 15MB.');
  const file_path = `${crypto.randomUUID()}.${EXT[type]}`;
  let error;
  try {
    ({ error } = await withTimeout(supabaseBrowser().storage.from(BUCKET).upload(file_path, blob, { contentType: type }), 60000));
  } catch { error = { message: 'late' }; }
  if (error) {
    throw new Error(/bucket not found/i.test(error.message) ? 'הוספת קבצים עוד לא הופעלה במערכת.' : 'הקובץ לא עלה. בדוק חיבור ונסה שוב.');
  }
  return { file_path, file_name };
}

// A file that was uploaded in this form and taken off before saving.
export const dropSpec = (path) => { supabaseBrowser().storage.from(BUCKET).remove([path]).catch(() => {}); };
