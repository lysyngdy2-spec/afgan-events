# Afgan S&L

ניהול אירועים ל-Afgan Sound & Light: אירועים, צוות, מפרט ציוד לפי המחסן, ספקים חיצוניים ושעות עבודה.

- Next.js 15 + Supabase (Auth עם גוגל, Postgres עם Row Level Security)
- מותקן למסך הבית כ-PWA
- הסכמה וההרשאות: `supabase/migrations/`
- מאגר הציוד: `lib/catalog.json`

משתני סביבה: ראו `.env.example`.

## Gear list import (PDF / photo of a page)

Warehouse screen -> "יש לך רשימת ציוד?". The file goes to `POST /api/gear-import` (admin only), a vision model reads every line
(name, quantity, kind, and whether it's already in the warehouse), the person reviews and taps once to save (`app/gearImportActions.js`).

Needs one of these in Vercel env (Production):
- `GEMINI_API_KEY` - free key from https://aistudio.google.com/apikey (no card). Optional `GEMINI_MODEL` to pin a model.
- or Vercel AI Gateway: `AI_GATEWAY_API_KEY`, or nothing at all if the team's gateway free credit works with the deployment's OIDC token.
Without either, the endpoint answers 503 with a friendly message.

## Work hours (`/hours`)

Each worker logs from/to per event (`work_hours`, migration 016). The admin sees one table per worker and month at `/hours/team`
and exports it as a Google Sheet in his own Drive (scope `drive.file`; needs the Google Sheets API enabled in the same Google Cloud project).
On the 30th a pg_cron job calls `POST /api/hours-report` with a one-time token and the admins get a push.
