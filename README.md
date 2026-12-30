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

Each worker logs from/to per event (`work_hours`, migration 016). Whoever is in `hours_viewers` (migration 019: Nir only) sees one table per worker and month at `/hours/team`
and exports it as a Google Sheet in his own Drive (scope `drive.file`; needs the Google Sheets API enabled in the same Google Cloud project).
On the 30th a pg_cron job calls `POST /api/hours-report` with a one-time token and the same people get a push.
Being an admin is not enough, and the list can't be changed from the app: `insert into hours_viewers select id from profiles where email = '...'` in the SQL editor.

## Reminder to leave

Every 5 minutes a pg_cron job (migration 018) looks for events whose setup time, or start time when there is no setup, is two and a half hours away or less,
and calls `POST /api/departure-reminder` with a one-time token. Everyone on the crew who hasn't declined and has notifications on gets one push.
The lead time is `lead` in `queue_departure_reminders()`. A new `/api` route the database calls must also be listed in the `middleware.js` matcher, or it gets a 401.

## Claude connector (`/api/mcp`)

A remote MCP server, so anyone on the team can tell their own Claude (app, web or Duet) "there's an event on Thursday" and it lands here.
No API key and no AI bill: each person uses their own Claude plan. Instructions for the team are in the app at `/claude`.

- Sign-in: Supabase Auth is the OAuth 2.1 server. Claude registers itself, the person approves on `/oauth/consent`, and every tool call runs with that person's token under RLS. The consent screen approves only Claude's own callback address.
- One-time setup in Supabase, Authentication > OAuth Server: enable the server, authorization path `/oauth/consent`, allow dynamic client registration. Site URL must be the production address.
- Tools (`lib/mcp/server.js`): list, details, team, create, update, cancel, answer. Crew is alerted as soon as an event is saved or they are added to it. Only cancelling returns a summary and a `confirm_code` first and changes nothing until it is called again with that code.
- Writes only the fields that were asked for. Prices and warehouse gear are not exposed.
