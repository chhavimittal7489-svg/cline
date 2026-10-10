# HTTP API contract

The phone lanes code against this file before the server side exists. **Only lane 1 edits it.** If you need a change, write it under "Needs from other lanes" in your lane handoff file and tell your human.

Status words: **exists** = running on `main` now. **planned** = not built yet; the owning lane builds exactly this.

## Conventions

- Base URL: the tunnel URL (`PUBLIC_BASE_URL`, e.g. `https://xyz.trycloudflare.com`) or `http://<laptop-LAN-IP>:3000`.
- Bodies are JSON unless marked **multipart**. Unknown extra fields are ignored.
- Auth: `Authorization: Bearer <token>` (token from `POST /users`, kept in SecureStore). Required everywhere **except** `GET /health`, `POST /users`, `GET /helplines`, `GET /buddy/photos/:file`, and the guardian endpoints under `/g/:token` (there the guardian token in the URL is the secret).
- Times are **epoch milliseconds** (numbers). The server writes times in messages in IST.
- Errors: `400 {"error":"invalid request","issues":[...]}` (validation), `401 {"error":"unauthorized"}`, `403 {"error":"<reason shown to user>"}`, `404 {"error":"session not found"}`, `500 {"error":"server error"}`, `502 {"error":"<outside service> unavailable"}`.
- **Safety rule 5:** `inSafeZone` is a boolean the phone works out itself. Safe-zone centres, radii and names are **never sent in any request**.
- **Safety rule 6:** panic (`POST /panic`) and medical (`POST /medical`) **never refuse, delay or mute anything because `inSafeZone` is true.**
- **Safety rule 1:** every first alert (timer, duress, lost contact, keyword, panic, medical, battery) is a fixed template sent instantly by plain code. AI only adds follow-ups and can never cancel or downgrade an alert (rule 2).

## Phase 1 endpoints (exists; copied unchanged from HANDOFF.md)

API (all except `POST /users` need `Authorization: Bearer <token>`):
- `POST /users {name, escalationWaitSeconds?}` → `{token, id, name, escalationWaitSeconds, contacts}`
- `GET /me`, `PATCH /me {name?, escalationWaitSeconds? (60–900)}`
- `POST /contacts {name, tier: inner|wider}` → `{id, linkCode, linkUrl (t.me/<bot>?start=CODE), linked}`, `DELETE /contacts/:id`
- `POST /sessions {destination?, timerMinutes?, battery?, inSafeZone}` → `{sessionId, timerEndsAt, guardianUrl}`
- `POST /sessions/:id/heartbeat {lat?, lng?, accuracy?, battery?, inSafeZone}`. No location is stored while `inSafeZone`.
- `POST /sessions/:id/end {reason: cancel|duress}` always returns `{ok:true}` (duress is indistinguishable). The phone checks the PIN locally.

Also exists: `GET /health` → `{"ok":true,"time":"<ISO>"}`.

Details from the code (same endpoints, more precise):
- Contact objects (in `/me` and from `POST /contacts`) are `{id, name, tier, position, linkCode, linkUrl, linked}`. `linkUrl` is `null` when `TELEGRAM_BOT_USERNAME` is not set. `tier` defaults to `inner`.
- `name` 1–60 chars; `destination` ≤ 120 chars; `timerMinutes` 1–240; `battery` integer 0–100; `escalationWaitSeconds` 60–900.
- Heartbeat returns `{"ok":true,"active":true}` while the session is open (**also for duress sessions**), and `{"ok":true,"active":false}` after it ended.
- `POST /sessions` ends the user's previous `active` session (one open session at a time). Duress sessions stay watched.

## Changes to existing endpoints (exists, lane 1; tested by `npm run smoke:2`)

### `GET /me` and `PATCH /me`: medical card
`GET /me` (and `POST /users`, `PATCH /me`) gain `medicalCard` (object or `null`). `PATCH /me` accepts it; send the whole card, `null` clears it. Every field optional, strings ≤ 200 chars:

```json
{ "medicalCard": { "bloodGroup": "B+", "allergies": "Penicillin", "conditions": "Asthma",
  "medications": "Salbutamol inhaler", "emergencyNotes": "Inhaler in left bag pocket", "homeAddress": "Hostel 7, IIT Guwahati" } }
```
Used in the medical alert to the inner circle and on the guardian page. Never sent to the AI agent except during a medical alert.

### `POST /sessions`: session kinds
New optional field `kind`: `"walk"` (default) or `"suspicion"`. Kind `"panic"` and `"medical"` are only created by `POST /panic`, `POST /sessions/:id/keyword` and `POST /medical`.

```json
// request
{ "kind": "suspicion", "battery": 80, "inSafeZone": false }
// response
{ "sessionId": "uuid", "kind": "suspicion", "timerEndsAt": null, "expiresAt": 1791630000000, "guardianUrl": "https://.../g/<token>" }
```
- `suspicion`: `expiresAt` = now + 30 min. The server ends it silently at `expiresAt` (no alert). After that, heartbeats return `{"ok":true,"active":false}` and the phone stops listening.
- `walk`: `expiresAt` is `null`.
- Dead man's switch (45 s) runs for `walk`, `suspicion` and `panic`, never inside a safe zone (rule 6). Not for `medical`.
- One open session at a time still applies: a new `walk`/`suspicion` ends the old `active` walk/suspicion. It never ends a `panic`, `medical` or duress session.

### `POST /sessions/:id/extend` (new, lane 1)
Suspicion mode only. `{"minutes": 30}` (optional, 5–60, default 30) → `{"expiresAt": 1791631800000}`. `409 {"error":"not a suspicion session"}` otherwise.

### Heartbeat during panic
Same endpoint `POST /sessions/:id/heartbeat`. During panic the phone sends it **every 5 s** (normally 15 s). For `panic` sessions the location **is stored even when `inSafeZone` is true** (rule 6: panic always works; this is the user's own active request, not passive tracking, and no zone definition is sent).

### Low battery (new alert, no new endpoint)
When a heartbeat reports `battery <= 10` for an open session outside a safe zone, the server sends a `battery_low` template alert once per session.

## Alert types

All are fixed templates sent instantly by plain code (rule 1), stored in `alerts.type`:

| type | fired by | inner circle | wider circle |
|---|---|---|---|
| `timer` | watchdog, walk timer ran out (exists) | live link | location only |
| `duress` | `POST /sessions/:id/end {reason:"duress"}` (exists) | live link | location only |
| `lost_contact` | watchdog, 45 s without heartbeat (exists) | live link | location only |
| `keyword` | `POST /sessions/:id/keyword` | live link + keyword heard | location only |
| `panic` | `POST /panic` | live link | location only |
| `medical` | `POST /medical` | live link + address + ambulance number + medical card | location + address |
| `battery_low` | heartbeat with `battery <= 10` | live link | not sent |

Every alert also starts the escalation agent (Cline SDK) **after** the template is sent. The agent can only add messages and move to the next contact; it never cancels or downgrades (rule 2).

## Suspicion mode, keyword, panic (exists, lane 1; used by lane 4)

Rules the server follows for keyword, panic and medical (all three):
- **Never refused.** If the `sessionId` (path or body) is unknown, ended, or a duress session, the server simply starts a new session of that kind and alerts. The phone should use the returned `sessionId` from then on.
- An `active` walk/suspicion session is upgraded in place (same id, same guardian link). Panic outranks medical: `POST /medical` on a panic session keeps `kind: "panic"` but still sends the medical alert.
- Suspicion mode's 30 min auto-off is cancelled the moment it becomes an emergency.
- The location sent with the request is stored even when `inSafeZone` is true.

### `POST /sessions/:id/keyword`: keyword heard
The phone sends this the moment on-device speech recognition hears a keyword. The server sends the `keyword` template alert **instantly**, turns the session into `kind: "panic"` (**same session id and guardian link**), then starts the agent follow-up. The phone stops speech recognition and starts recording right away; it does not wait for the reply.

```json
// request
{ "keyword": "bachao",
  "snippets": [ { "text": "chhodo mujhe bachao", "at": 1791628800000 }, { "text": "help", "at": 1791628795000 } ],
  "lat": 26.1878, "lng": 91.6916, "accuracy": 12, "battery": 54, "inSafeZone": false }
// response
{ "ok": true, "sessionId": "uuid", "kind": "panic", "chunkSeconds": 10, "heartbeatSeconds": 5 }
```
- `keyword` 1–40 chars. `snippets`: last ≤ 10 recognised phrases (each ≤ 300 chars), newest first. Used only by the agent follow-up.
- Works on `walk` or `suspicion` sessions. Calling it twice is harmless (one `keyword` alert per session).

### `POST /panic`: panic button
Always works, also inside a safe zone (rule 6). With `sessionId` of an open session it upgrades that session (same guardian link); without, it creates a new `panic` session.

```json
// request
{ "sessionId": "uuid-or-omit", "lat": 26.1878, "lng": 91.6916, "accuracy": 12, "battery": 54, "inSafeZone": true }
// response
{ "ok": true, "sessionId": "uuid", "kind": "panic", "guardianUrl": "https://.../g/<token>", "chunkSeconds": 10, "heartbeatSeconds": 5 }
```
- `lat`/`lng` optional (send them if known; the 5 s heartbeats add more).
- Ending panic: `POST /sessions/:id/end {reason: "cancel" | "duress"}` exactly like a walk (same identical reply).

### `POST /sessions/:id/audio`: panic audio chunk (**multipart**)
One 10 s chunk per request, uploaded as soon as it is recorded. If offline, the phone queues chunks on disk and retries in `seq` order.

| part | type | rules |
|---|---|---|
| `seq` | field, integer | 0, 1, 2 … per session |
| `startedAt` | field, epoch ms | when this chunk started recording |
| `durationMs` | field, integer | usually ~10000 |
| `audio` | file | `audio/mp4` (`.m4a`, expo-audio default), ≤ 2 MB |

Response `{"ok": true, "seq": 3, "duplicate": false}`. **Idempotent:** the same `seq` again returns `200 {"ok":true,"seq":3,"duplicate":true}` and keeps the first file, so retries are always safe. Only accepted for `panic` sessions (`409 {"error":"not a panic session"}` otherwise). Missing file → `400 {"error":"missing audio file"}`; file over 2 MB → `413`. Files are saved as `server/data/audio/<sessionId>/<seq>.m4a`. Transcription (Groq Whisper) is **not built yet**; `transcript` stays `null` until it is.

### `GET /sessions/:id/status`: alert timeline for the phone ("Stay with me")
The phone polls every 5 s while a session is open.

```json
{ "sessionId": "uuid", "kind": "panic", "status": "active",
  "startedAt": 1791628700000, "timerEndsAt": null, "expiresAt": null,
  "inSafeZone": false, "lastHeartbeatAt": 1791628890000, "chunksReceived": 4,
  "timeline": [
    { "at": 1791628800000, "kind": "alert", "text": "Alert sent to Mum and Riya: keyword \"bachao\" heard" },
    { "at": 1791628815000, "kind": "agent", "text": "Follow-up sent with nearest police station" },
    { "at": 1791628900000, "kind": "ack", "text": "Riya is on it" } ] }
```
- `status`: `active` or `ended`. **A duress session shows exactly what a cancelled session shows** (`status: "ended"`, nothing from the duress alert onwards in `timeline`, `chunksReceived: 0`), so the phone can never reveal it (rule 7).
- `timeline[].kind`: `alert` | `agent` | `ack` | `info`. Texts are ready to display. `info` covers "Could not reach Mum (Telegram link not opened yet?)" and "No contacts set up to alert: …". `agent` items appear once the agent is built.

## Medical and helplines (exists, lane 1; used by lane 4)

### `POST /medical`: medical fast-dial
The phone opens the dialler **immediately** with its cached ambulance number (from `GET /helplines`, fallback `112`) and sends this in parallel; it never waits for the reply before dialling. Always works, also inside a safe zone (rule 6).

```json
// request (address and state come from expo-location reverseGeocodeAsync on the phone)
{ "sessionId": "uuid-or-omit", "lat": 26.1878, "lng": 91.6916, "accuracy": 12, "battery": 54,
  "inSafeZone": true, "address": "Hostel 7, IIT Guwahati, North Guwahati", "state": "Assam" }
// response
{ "ok": true, "sessionId": "uuid", "guardianUrl": "https://.../g/<token>",
  "ambulance": { "number": "108", "purpose": "Ambulance (Mrityunjoy 108)", "sourceUrl": "https://nhm.assam.gov.in/..." },
  "address": "Hostel 7, IIT Guwahati, North Guwahati" }
```
- Creates (or upgrades to) a `medical` session and sends the `medical` template to the inner circle: address, maps link, ambulance number and the medical card.
- `ambulance` = the `data/helplines.json` entry with `"ambulance": true` for `state`; otherwise the national `112` entry. Never an AI-made number (rule 3).
- The phone shows `address` in large text (from its own reverse geocode if the server is unreachable).

### `GET /helplines?state=Assam` (no auth)
```json
{ "state": "Assam",
  "ambulance": { "number": "108", "purpose": "Ambulance (Mrityunjoy 108)", "coverage": "Assam", "sourceUrl": "https://...", "dateVerified": "2026-10-10" },
  "helplines": [ { "number": "112", "purpose": "Single emergency number: police, fire, ambulance", "coverage": "National", "sourceUrl": "https://...", "dateVerified": "2026-10-10" } ] }
```
- Returns national entries plus entries whose `coverage` equals `state` (case-insensitive). `state` optional (national only).
- Entries without `sourceUrl` are never returned (rule 3). The phone shows `sourceUrl` as "Source" under each number and caches the reply for offline use.

## Nearby help (planned, lane 2; used by lane 4 and the agent)

### `GET /places/nearby?type=police&lat=26.1878&lng=91.6916` (auth)
`type`: `police` | `hospital`. Optional `limit` (1–10, default 5). Google Places API (New) `searchNearby`, ranked by distance, radius 8 km.

```json
{ "type": "police", "source": "Google Maps",
  "places": [ { "placeId": "ChIJ...", "name": "Jalukbari Police Station", "address": "NH 17, Jalukbari, Guwahati, Assam 781014",
    "phone": "0361 257 0255", "lat": 26.1551, "lng": 91.6624, "distanceMeters": 3800,
    "mapsUrl": "https://www.google.com/maps/place/?q=place_id:ChIJ..." } ] }
```
- **Only data returned by Google.** `phone` is `null` when Google has none; never filled in from anywhere else (rule 3). The phone shows "Source: Google Maps" under the list.
- `502 {"error":"Google Places unavailable"}` on failure. The phone then shows the helplines list instead.
- Server-side function for the agent (lane 2 exports it, lane 1 calls it): `findNearby(type: "police" | "hospital", lat: number, lng: number, limit = 3): Promise<Place[]>` in `server/src/places/nearby.ts`, returning the same `Place` objects.

## Guardian page (planned, lane 2; audio endpoint lane 1)

No auth header: the guardian token in the URL is the secret. Works for every session kind.

### `GET /g/:token` (lane 2)
Returns the guardian HTML page (Leaflet + OpenStreetMap). Unknown token → simple "This link is not valid" page with status 404.

### `GET /g/:token/data` (lane 2)
The page polls this every 5 s.

```json
{ "name": "Priya", "kind": "panic", "status": "active", "destination": "Hostel 7",
  "startedAt": 1791628700000, "endedAt": null, "battery": 54, "inSafeZone": false,
  "lastHeartbeatAt": 1791628890000, "lostContact": false,
  "trail": [ { "lat": 26.1878, "lng": 91.6916, "accuracy": 12, "at": 1791628880000 } ],
  "alerts": [ { "type": "keyword", "at": 1791628800000, "message": "SafeWalk alert: ..." } ],
  "acks": [ { "name": "Riya", "at": 1791628900000 } ],
  "medicalCard": null,
  "audio": [ { "seq": 0, "startedAt": 1791628801000, "durationMs": 10000, "url": "/g/<token>/audio/0", "transcript": "chhodo mujhe" } ],
  "summary": { "text": "...", "label": "AI summary — may contain errors", "audioUrl": "/g/<token>/audio/0", "at": 1791628950000 } }
```
- `trail`: newest last, at most the last 200 points. Empty while she is inside a safe zone (nothing is stored there).
- `status`: `active` or `ended`. A duress session shows `active` here (the family must see it), unlike the phone.
- `medicalCard`: only filled for `medical` sessions.
- `summary`: `null` until the agent writes one. **Always shown with its `label` and a link to the original audio** (rule 4).
- `transcript`: `null` until Groq returns.
- `alerts[].message` is the exact text that was sent.

Data source for lane 2: tables `users(name)`, `sessions`, `locations`, `alerts`, `acks` in `server/src/db.ts`, plus lane 1's planned tables `audio_chunks(session_id, seq, started_at, duration_ms, file, transcript)`, `summaries(session_id, text, created_at)`, and the planned columns `sessions.expires_at`, `users.medical_card` (JSON text). Until lane 1 adds them, return `[]` / `null` for those fields.

### `POST /g/:token/ack` (lane 2): "I'm on it"
```json
// request (contactCode is the 6-char code from the contact's personal link, optional)
{ "name": "Riya", "contactCode": "K7P2QX" }
// response
{ "ok": true }
```
- Inserts a row into `acks(session_id, contact_id, name, at)`; `contact_id` from `contactCode` when it matches, otherwise `null`.
- The agent stops escalating once any ack exists (it reads `acks`).
- Personal links: alerts may use `/g/<token>?c=<linkCode>` so the page can pre-fill the name and send `contactCode`.

### `GET /g/:token/audio/:seq` (lane 1, exists)
Streams the audio chunk (`audio/mp4`) for the guardian page player. 404 if missing.

Lane 1 tables/columns that now **exist** (lane 2 can read them): `audio_chunks(session_id, seq, started_at, duration_ms, file, mime, bytes, transcript, created_at)`, `summaries(id, session_id, text, created_at)` (empty until the agent is built), `sessions.expires_at`, `sessions.keyword`, `sessions.snippets` (JSON), `users.medical_card` (JSON text), `alerts.sent_to` / `alerts.failed_to` (JSON arrays of contact names).

## Walking buddy (planned, lane 2; screens also lane 2)

Buddy features need an institute-verified email (`INSTITUTE_EMAIL_DOMAIN`, currently `iitg.ac.in`). All endpoints use the normal user bearer token. Lane 2 stores its data in its own tables (`CREATE TABLE IF NOT EXISTS` in `server/src/buddy/`).

### `POST /buddy/email/start`
`{"email": "priya@iitg.ac.in"}` → `{"ok": true, "expiresAt": 1791629400000}`.
- `403 {"error":"Use your @iitg.ac.in email"}` for any other domain (case-insensitive check of the part after `@`).
- Sends a 6-digit code, valid 10 min. Allowed shortcut (BRIEF): if email sending isn't set up, the code is **printed in the server log** (`buddy code for priya@iitg.ac.in: 482913`).

### `POST /buddy/email/verify`
`{"email": "priya@iitg.ac.in", "code": "482913"}` → `{"ok": true, "verified": true, "email": "priya@iitg.ac.in"}`. Wrong or expired code → `400 {"error":"Code is wrong or expired"}`. Max 5 tries per code.

### `GET /buddy/me`
`{"verified": true, "email": "priya@iitg.ac.in", "photoUrl": "/buddy/photos/<file>.jpg" }` (`photoUrl` `null` if none; `verified: false` and `email: null` before verification).

### `POST /buddy/photo` (**multipart**)
Part `photo`: `image/jpeg` or `image/png`, ≤ 3 MB (expo-image-picker with `quality: 0.6`). → `{"ok": true, "photoUrl": "/buddy/photos/<file>.jpg"}`. Requires verified email.

### `GET /buddy/photos/:file` (no auth)
Serves the photo. File names are random, so they can't be guessed.

### `POST /buddy/requests`: "Create a walk" (requires verified email)
```json
// request
{ "from": "Library", "to": "Hostel 7", "leavesAt": 1791630000000, "note": "Leaving after the 8 pm lab" }
// response
{ "id": "uuid", "from": "Library", "to": "Hostel 7", "leavesAt": 1791630000000, "note": "Leaving after the 8 pm lab", "status": "open" }
```
`from`/`to` 1–60 chars (place names typed or picked by the user, not coordinates). `leavesAt` from now to now + 24 h. `note` ≤ 140 chars, optional.

### `GET /buddy/requests`: "Departures" list
Open requests of **other** verified users leaving in the next 3 h, soonest first, plus `mine` (the caller's own open/matched requests):

```json
{ "requests": [ { "id": "uuid", "from": "Cafeteria", "to": "Hostel zone", "leavesAt": 1791630600000, "note": null,
                  "name": "Ananya", "photoUrl": "/buddy/photos/x.jpg", "sameRoute": true } ],
  "mine": [ { "id": "uuid", "from": "Library", "to": "Hostel 7", "leavesAt": 1791630000000, "status": "open" } ] }
```
`sameRoute`: `from` and `to` match one of the caller's open requests (case- and space-insensitive) **and** `leavesAt` is within ±20 min. Same-route requests come first.

### `POST /buddy/requests/:id/join`: "Request to join"
`{}` → `{"ok": true, "matchId": "uuid", "status": "pending"}`. Can't join your own request (`409`).

### `GET /buddy/matches`
```json
{ "matches": [ { "id": "uuid", "requestId": "uuid", "from": "Library", "to": "Hostel 7", "leavesAt": 1791630000000,
                 "role": "owner", "status": "pending", "otherName": "Ananya", "otherPhotoUrl": "/buddy/photos/x.jpg" } ] }
```
`role`: `owner` (my request, someone wants to join) or `joiner`. `status`: `pending` | `accepted` | `declined`.

### `POST /buddy/matches/:id/accept`
Owner only. `{}` → `{"ok": true, "status": "accepted"}`. Both users' **inner circles** are notified via `notify()` with a fixed template: "Priya is walking from Library to Hostel 7 at 8:30 pm with Ananya (verified @iitg.ac.in). Ananya's photo: <url>". The request becomes `matched`.

### `POST /buddy/matches/:id/decline`
Owner only. `{}` → `{"ok": true, "status": "declined"}`.

## Server modules for lane 2

- Stub plugins already registered in `app.ts`: `server/src/routes/guardian.ts`, `server/src/places/routes.ts`, `server/src/buddy/routes.ts`. Add routes inside them; never edit `app.ts`.
- Use `@fastify/multipart` inside your own plugin for `/buddy/photo` (register it in the plugin, not globally).
- Store photos in `server/data/buddy-photos/` (gitignored with `server/data/`).

## Owner summary

| Endpoint | Lane | Status |
|---|---|---|
| `GET /health`, `POST /users`, `GET/PATCH /me`, `POST/DELETE /contacts`, `POST /sessions`, `/heartbeat`, `/end` | 1 | exists |
| `medicalCard` in `/me`, session `kind`, `POST /sessions/:id/extend`, `battery_low` | 1 | exists |
| `POST /sessions/:id/keyword`, `POST /panic`, `POST /sessions/:id/audio`, `GET /sessions/:id/status`, `GET /g/:token/audio/:seq` | 1 (`routes/panic.ts`, `audio.ts`, `status.ts`) | exists |
| `POST /medical`, `GET /helplines` | 1 (`routes/help.ts`) | exists |
| Escalation agent follow-ups, Groq transcription, AI summary | 1 (`server/agent/`) | planned |
| `GET /places/nearby`, `findNearby()` | 2 (`places/`) | planned |
| `GET /g/:token`, `GET /g/:token/data`, `POST /g/:token/ack` | 2 (`routes/guardian.ts`) | planned |
| `/buddy/*` | 2 (`buddy/`) | planned |
