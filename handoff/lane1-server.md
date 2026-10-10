# Lane 1: Server + agent (lead)

Owner files: see `docs/LANES.md`. Only lane 1 edits this file.

## Current status
- Phase 1 server works: users, contacts, walk sessions, heartbeats, timer alert, duress, 45 s dead man's switch, fixed-template alerts, Telegram + console notifier, Telegram contact linking. Tested with `npm run smoke` (20/20 PASS, console notifier).
- Telegram bot token checked with `getMe` (bot answers, username matches `.env`). Real linking with a phone not yet tested.
- Cline credits key checked: `POST https://api.cline.bot/api/v1/chat/completions` with `anthropic/claude-haiku-5.5` returned "OK". **Model ids use a dot** (`claude-haiku-5.5`, `claude-opus-5.5`); `claude-haiku-5-5` returns 404 "model not found".
- Google Places (New) `searchNearby` works with the key (tested near IIT Guwahati, type `police`). Results can include non-police places, so lane 2 should filter by `primaryType`.
- `config.ts` has `agentProvider`, `agentModel`, `clineApiKey`, `googleMapsApiKey`.
- Parallel setup done: `docs/LANES.md`, `docs/API.md`, lane handoff files, stub plugins registered in `app.ts` (`routes/panic.ts`, `routes/help.ts`, `routes/guardian.ts`, `places/routes.ts`, `buddy/routes.ts`).

## In progress
- Nothing half-done. Next task starts the escalation agent.

## Next steps
1. Escalation agent in `server/agent/` (Cline SDK `Agent` + `createTool`, provider `cline`): tools `get_session_context`, `send_notification`, `check_acknowledgements`, `find_nearby` (calls lane 2's `findNearby`; stub until it lands), `get_helplines`, `get_transcripts`. Starts after every template alert; contact 1 → wait `escalation_wait_seconds` → contact 2 → … stops on ack. Can never cancel (rule 2). Log every step visibly for the demo.
2. `GET /helplines` + `POST /medical` in `routes/help.ts`; `medicalCard` on `/me` (`users.medical_card`).
3. Session `kind` (`walk` / `suspicion`), `expires_at`, `POST /sessions/:id/extend`, `battery_low` alert.
4. `routes/panic.ts`: `POST /sessions/:id/keyword`, `POST /panic`, `POST /sessions/:id/audio` (multipart, idempotent by seq), `GET /sessions/:id/status`, `GET /g/:token/audio/:seq`. Tables `audio_chunks`, `summaries`.
5. Groq Whisper transcription per chunk; AI follow-up + summary labelled "AI summary — may contain errors" with a link to the audio.
6. Extend the smoke test for each new endpoint.

## How to run
See `README.md`. Smoke test: README "Server end-to-end smoke test".

## Environment variables needed
All in `.env.example`. Lane 1 uses: `PORT`, `PUBLIC_BASE_URL`, `CLINE_API_KEY`, `AGENT_PROVIDER=cline`, `AGENT_MODEL=anthropic/claude-haiku-5.5`, `NOTIFY_PROVIDER`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `GROQ_API_KEY`, `HEARTBEAT_TIMEOUT_SECONDS`, `ESCALATION_WAIT_SECONDS`.

## Known issues and workarounds
- Only one server may poll the Telegram bot at a time (409 Conflict). Lanes 2–4 run their own server with `NOTIFY_PROVIDER=console` and an empty `TELEGRAM_BOT_TOKEN`.
- Terminal output in the agent's shell is sometimes blank; rerun the command alone.

## Needs from other lanes
- Lane 2: `findNearby()` exported from `server/src/places/nearby.ts` with the signature in `docs/API.md` (the agent's `find_nearby` tool calls it).
- Lane 2: `POST /g/:token/ack` writing to `acks` (the agent stops escalating on it).

## Last commit
See `git log -1` (recorded in `HANDOFF.md` after each lane 1 task).
