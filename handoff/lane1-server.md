# Lane 1: Server + agent (lead)

Owner files: see `docs/LANES.md`. Only lane 1 edits this file.

## Current status
- Phase 1 server works: users, contacts, walk sessions, heartbeats, timer alert, duress, 45 s dead man's switch, fixed-template alerts, Telegram + console notifier, Telegram contact linking. Tested with `npm run smoke` (20/20 PASS, console notifier).
- Telegram bot token checked with `getMe` (bot answers, username matches `.env`). Real linking with a phone not yet tested.
- Cline credits key checked: `POST https://api.cline.bot/api/v1/chat/completions` with `anthropic/claude-haiku-5.5` returned "OK". **Model ids use a dot** (`claude-haiku-5.5`, `claude-opus-5.5`); `claude-haiku-5-5` returns 404 "model not found".
- Google Places (New) `searchNearby` works with the key (tested near IIT Guwahati, type `police`). Results can include non-police places, so lane 2 should filter by `primaryType`.
- `config.ts` has `agentProvider`, `agentModel`, `clineApiKey`, `googleMapsApiKey`.
- Parallel setup done: `docs/LANES.md`, `docs/API.md`, lane handoff files, stub plugins registered in `app.ts`.
- **All lane 1 no-AI endpoints in `docs/API.md` work** (fixed templates, rule 1). Tested with `npm run smoke:2` → **46/46 PASS**, and `npm run smoke` → 20/20 PASS (no regression), both against a server with `NOTIFY_PROVIDER=console`, `HEARTBEAT_TIMEOUT_SECONDS=10`; zero error lines in the server log; alert texts read in the log.
  - `medicalCard` on `POST /users`, `GET/PATCH /me` (`users.medical_card` JSON; `null` clears).
  - Session kinds `walk` / `suspicion` (`expiresAt` = +30 min, silent auto-off in the watchdog, `POST /sessions/:id/extend`); `panic` / `medical` created only by their endpoints.
  - `POST /sessions/:id/keyword`: stores keyword + snippets, instant `keyword` alert, same session becomes `panic`, once per session.
  - `POST /panic`: instant `panic` alert; upgrades an active walk/suspicion (same guardian link) or creates a new session.
  - `POST /sessions/:id/audio`: multipart (`@fastify/multipart`, registered inside `routes/audio.ts`), saved to `server/data/audio/<sessionId>/<seq>.m4a`, idempotent by `seq` (`INSERT OR IGNORE` claims the seq before writing), 2 MB limit, panic sessions only. No transcription yet.
  - `GET /g/:token/audio/:seq`: streams a chunk for lane 2's guardian page.
  - `POST /medical`: instant `medical` alert (address, maps link, ambulance number, medical card) to the inner circle; wider circle gets location + address; returns 108 for Assam, else 112, from `data/helplines.json` only.
  - `GET /helplines?state=`: national + that state, entries without `sourceUrl` hidden, no auth.
  - `battery_low`: once per session when a heartbeat reports `battery <= 10` outside a safe zone; inner circle only.
  - `GET /sessions/:id/status`: timeline built from `alerts.sent_to` / `failed_to` + `acks`. Duress sessions return exactly what a cancelled session returns (rule 7).
  - Panic, keyword and medical work with `inSafeZone: true` and store the location they were sent with; panic-session heartbeats also store location inside a safe zone. Medical sessions have no dead man's switch.
- Code layout: `sessionStore.ts` (shared session helpers: create, upgrade, record position), `helplines.ts`, `routes/panic.ts` (keyword, panic, status) → `routes/audio.ts`, `routes/status.ts`; `routes/help.ts` (helplines, medical). DB columns are added with `ALTER TABLE` on start, so existing `safewalk.db` files keep working.

## In progress
- Nothing half-done.

## Next steps
1. Escalation agent in `server/agent/` (Cline SDK `Agent` + `createTool`, provider `cline`, model `anthropic/claude-haiku-5.5`): tools `get_session_context`, `send_notification`, `check_acknowledgements`, `find_nearby` (calls lane 2's `findNearby`; stub until it lands), `get_helplines`, `get_transcripts`. Started from `fireAlert()` after the template is sent; contact 1 → wait `escalation_wait_seconds` → contact 2 → … stops on ack. Can never cancel (rule 2). Writes `agent` items to the status timeline. Log every step visibly for the demo.
2. Keyword follow-up via the agent: keyword + snippets + trail + battery + nearest police station.
3. Groq Whisper transcription per audio chunk (fill `audio_chunks.transcript`); AI summary into `summaries`, labelled "AI summary — may contain errors" with a link to the audio.
4. Extend the smoke tests for the agent (with a fake model or the cheap model).
5. Keep `HANDOFF.md` and `docs/API.md` current as the agent lands.

## How to run
See `README.md`. Smoke tests (server started with the console notifier):
- `npm run smoke` (Phase 1, ~75 s, needs `HEARTBEAT_TIMEOUT_SECONDS=10`)
- `npm run smoke:2` (lane 1 no-AI endpoints, ~10 s)
- Use `$env:SMOKE_BASE_URL='http://localhost:<port>'` if the server isn't on 3000.

## Environment variables needed
All in `.env.example`. Lane 1 uses: `PORT`, `PUBLIC_BASE_URL`, `CLINE_API_KEY`, `AGENT_PROVIDER=cline`, `AGENT_MODEL=anthropic/claude-haiku-5.5`, `NOTIFY_PROVIDER`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `GROQ_API_KEY`, `HEARTBEAT_TIMEOUT_SECONDS`, `ESCALATION_WAIT_SECONDS`.

## Known issues and workarounds
- Only one server may poll the Telegram bot at a time (409 Conflict). Lanes 2–4 run their own server with `NOTIFY_PROVIDER=console` and an empty `TELEGRAM_BOT_TOKEN`.
- Terminal output in the agent's shell is sometimes blank; rerun the command alone. Commands over 30 s time out in the agent's shell: run the Phase 1 smoke test in the background and read its log.
- On Yash's laptop, port 3000 is used by a server started from `C:\dev\Cline hackathon - copy` (another folder; possibly a lane test copy). Tests in this task used port 3055. Before the demo, make sure only the real server runs and only it polls Telegram.

## Needs from other lanes
- Lane 2: `findNearby()` exported from `server/src/places/nearby.ts` with the signature in `docs/API.md` (the agent's `find_nearby` tool calls it).
- Lane 2: `POST /g/:token/ack` writing to `acks` (the agent stops escalating on it).

## Last commit
- `01248a9` Keyword, panic, medical fast-dial and battery_low send instant template alerts (also inside safe zones); medical card on /me; suspicion sessions auto-off after 30 min; idempotent panic audio upload; helplines by state; phone status timeline (duress looks cancelled). smoke:2 46/46, smoke 20/20
- (plus a lane-file-only commit on top recording this hash; see `git log -1`)
