# Lane 2: Guardian + places + buddy

Owner files: see `docs/LANES.md`. Only lane 2 edits this file.

## Current status
- Not started. Stub plugins exist and are registered in `server/src/app.ts`: `server/src/routes/guardian.ts`, `server/src/places/routes.ts`, `server/src/buddy/routes.ts`. Add routes inside them only.
- The Google Maps key in `.env` works for Places API (New) `searchNearby` (tested by lane 1 near IIT Guwahati). Results for `police` can include unrelated places: filter on `primaryType`.

## In progress
- Nothing yet.

## Next steps
1. Guardian page (Phase 2, demo step 2): `GET /g/:token` (HTML in `server/public/`, Leaflet from a CDN `<script>`), `GET /g/:token/data`, `POST /g/:token/ack`. Exact JSON in `docs/API.md`. Mobile-first layout (family opens it on a phone from Telegram). Show "AI summary — may contain errors" + audio link whenever `summary` exists.
2. Places (Phase 3–4): `server/src/places/nearby.ts` exporting `findNearby()` (needed by lane 1's agent), then `GET /places/nearby`. Show "Source: Google Maps". Never invent phone numbers.
3. Buddy (Phase 4, demo step 8): `/buddy/*` endpoints, tables created with `CREATE TABLE IF NOT EXISTS` in `server/src/buddy/`, code printed in the server log, photos in `server/data/buddy-photos/`. Then `mobile/src/app/buddy.tsx` + `mobile/src/features/buddy/**` (radar + departures list, like `UI_reference/general app UI/design 2` "Walk together" and `find a buddy/`), using lane 3's API client.

## How to run
See `README.md`. Run your own server with `NOTIFY_PROVIDER=console` and an empty `TELEGRAM_BOT_TOKEN` (only lane 1 polls the bot). Test the guardian page by starting a walk with `Invoke-RestMethod` and opening the returned `guardianUrl`.

## Environment variables needed
`GOOGLE_MAPS_API_KEY`, `INSTITUTE_EMAIL_DOMAIN` (read from `process.env` in your own modules, never via `config.ts`), plus `PUBLIC_BASE_URL` (import `config` read-only if needed).

## Known issues and workarounds
- Lane 1's planned columns/tables (`sessions.expires_at`, `users.medical_card`, `audio_chunks`, `summaries`) may not exist yet. Return `[]` / `null` for those fields until they do (check with `PRAGMA table_info`).

## Needs from other lanes
- (none yet)

## Last commit
- (none yet)
