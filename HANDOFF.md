# Handoff (shared overview)

Four laptops work in parallel. **Per-lane status, next steps and "Needs from other lanes" live in `handoff/`:**

| Lane | File |
|---|---|
| 1 Server + agent (lead) | `handoff/lane1-server.md` |
| 2 Guardian + places + buddy | `handoff/lane2-guardian-buddy.md` |
| 3 Mobile core | `handoff/lane3-mobile-core.md` |
| 4 Mobile safety | `handoff/lane4-mobile-safety.md` |

File ownership: `docs/LANES.md`. HTTP contract: `docs/API.md`. Only lane 1 edits this file.

**Repo:** https://github.com/chhavimittal7489-svg/cline

## Current status (all lanes built on one laptop, 10 Oct 2026 evening)
- **Team decision:** parallel lanes were dropped; everything was built on Yash's laptop. `docs/LANES.md` is kept for reference only.
- **Server: every feature built.** Tested with console notifier:
  - `npm run smoke` 20/20 (walk, timer, duress, dead man's switch, safe zone)
  - `npm run smoke:2` 46/46 (medical card, suspicion mode, keyword, panic, audio upload, medical fast-dial, battery, helplines, status timeline)
  - `npm run smoke:3` 19/19 with `AGENT_ENABLED=false` (guardian page + data, "I'm on it", escalation visible, duress is live for family, Google Places police, buddy email code + same-route match + accept)
  - **Escalation agent tested once for real** (Cline credits, `anthropic/claude-haiku-5.5`): after a panic it called its tools and sent a calm follow-up with the live link to contact 1 in 3 iterations. If the AI fails or is off, a fixed reminder is sent instead; the ladder (who/when/stop on ack) is plain code.
  - Groq transcription + AI summary are wired (`server/src/transcribe.ts`, `agent/summary.ts`) but **not yet tested with real audio**.
- **App: every screen built** (Home, Walk, SOS, Help, Rise placeholder, Settings, Private zones map, I feel uneasy, Medical card, Walking buddy). `npx tsc --noEmit` clean and `npx expo export --platform android` bundles (3.1 MB). **Not yet run on a phone**: needs the demo-day steps in README.
- **Dev build #2** APK, installed on both demo phones (Android 14 and Android 16): https://expo.dev/artifacts/eas/kf7f558I2teZ6wesg_W6sIlb1z9UU6nZBNpa6DjUPVU.apk (build page: https://expo.dev/accounts/astra-yages/projects/mobile/builds/5045df25-222e-42a7-912d-461c25b335ff). Contains every native module; JS-only changes need no rebuild.
- Keys checked by lane 1: Telegram bot (`getMe` OK), Cline API (`anthropic/claude-haiku-5.5` replied), Google Places (New) `searchNearby` OK.

## In progress
- Nothing half-done in code. Next is testing on the two phones.

## Next steps (ordered)
1. Follow README "Demo day" on both phones: Settings, contacts, Telegram links, a safe zone.
2. Run the 8 demo steps once and note what breaks (most likely: speech recognition language on each phone, background location permission, audio upload size).
3. Switch `AGENT_MODEL` to `anthropic/claude-opus-5.5` for the final demo (test once first).
4. Rehearse the demo end to end.

## How to run
See `README.md` → "Demo day: run everything from this laptop" (and the fresh-laptop setup above it).

## Decisions
- Notifier: **Telegram** (console for testing). Speech-to-text: **Groq** `whisper-large-v3-turbo`.
- Agent: Cline SDK `@cline/sdk` 0.0.92, provider **`cline`** (bills the team's Cline credits via `CLINE_API_KEY`). Testing `anthropic/claude-haiku-5.5`, demo `anthropic/claude-opus-5.5`. Model ids use a **dot** (`5.5`, not `5-5`).
- Escalation wait: default 300 s, set from app Settings (1 min for demo step 6).
- Demo location: Guwahati, Assam. Medical fast-dial: 108 in Assam, 112 elsewhere. Institute domain: `iitg.ac.in`.
- Demo phones: 2 (Android 14, Android 16). Phone A = Priya (SafeWalk); phone B = family (Telegram + guardian link) and the second phone for the buddy match. Teammates' Telegram accounts are extra contacts.
- UI: Artemis layout (`UI_reference/general app UI/design 2/WhatsApp Image 2026-10-10 at 2.45.09 PM.jpeg`) with the light pink/lilac palette from `design 1`. Tabs: Home / Walk / SOS (centre) / Help / Rise (Rise is a placeholder). Maps follow `maps reference/`, buddy follows `find a buddy/`.

## Environment variables
Real values are never written here or committed. Every variable is explained in `.env.example`.

| Variable | What it is | Where to get it | Set up? |
|---|---|---|---|
| `PORT` | Server port (default 3000) | — | Default |
| `PUBLIC_BASE_URL` | Tunnel URL used in guardian links | Output of `npm run tunnel` (changes each restart) | Per session |
| `CLINE_API_KEY` | Agent LLM access, billed to the team's Cline credits | app.cline.bot → Settings → API Keys (team private chat) | Yes (lane 1 laptop) |
| `AGENT_PROVIDER` | Cline SDK provider id: `cline` | — | Default |
| `AGENT_MODEL` | `anthropic/claude-haiku-5.5` for testing, `anthropic/claude-opus-5.5` for the demo | — | Default |
| `NOTIFY_PROVIDER` | `telegram` or `console` (lanes 2–4 use `console`) | — | Default |
| `TELEGRAM_BOT_TOKEN` | Sends alerts to contacts. Only lane 1's server uses it | Team private chat (@BotFather) | Yes |
| `TELEGRAM_BOT_USERNAME` | Bot username without @, for contact links | @BotFather | Yes |
| `GROQ_API_KEY` | Speech-to-text for panic audio chunks | Team private chat (console.groq.com) | Yes |
| `GOOGLE_MAPS_API_KEY` | Places API (server, lane 2) + Maps SDK (EAS env var) | Team private chat (Google Cloud console) | Yes |
| `HEARTBEAT_TIMEOUT_SECONDS` | Dead man's switch timeout (45) | — | Default |
| `ESCALATION_WAIT_SECONDS` | Default escalation wait (300) | — | Default |
| `INSTITUTE_EMAIL_DOMAIN` | Allowed domain for buddy sign-up (`iitg.ac.in`) | — | Default |

## Accounts and keys
| Service | Status |
|---|---|
| GitHub repo | Created |
| Telegram bot | Created, token verified |
| Cline API key (credits) | Created, verified |
| Groq (speech-to-text) | Key obtained |
| Expo account (dev build) | Created |
| Google Places / Maps | Created, Places verified |

Helplines: `data/helplines.json` (8 entries verified 10 Oct 2026, all with source URLs). **1091 is left out** until the team finds an official source.

## Known issues and workarounds
- **Only one server may poll the Telegram bot at a time** (409 Conflict). Lanes 2–4 run their own server with `NOTIFY_PROVIDER=console` and an empty `TELEGRAM_BOT_TOKEN`.
- **Telegram limit:** a bot can only message people who pressed Start on it once. Every emergency contact must open their link during setup; test with every team phone before the demo.
- **npm 11 blocks install scripts.** After `npm ci` in `server/`, run `node node_modules\cloudflared\lib\cloudflared.js bin install` once (see README).
- **EAS uses npm 10 with `npm ci`.** Before a new build, check with `npx npm@10 install --package-lock-only --include=dev` in `mobile/`.
- **Port 3000 on this laptop** was taken by a server started from `C:\dev\Cline hackathon - copy`. Close it before the demo, or it will fight over the Telegram bot (409 Conflict seen in the log today).
- **Walking-buddy photos are not built** (`photoUrl` is always `null`); avatars show initials. The buddy email code is printed in the server log (allowed shortcut).
- **Speech recognition** uses `hi-IN` and falls back to `en-IN` if the phone doesn't support Hindi; "help", "bachao" and "बचाओ" are matched. Not yet tested on the phones.
- **Background location** uses a foreground-service notification ("SafeWalk is with you"). If Android blocks it, heartbeats still run while the app is open.
- **Google Maps key is unrestricted** (hackathon shortcut). Restrict it after the demo.

## Last commit
- `6cdd784` Demo-day README steps; app stops when the server ends a session; server log shows agent on/off; AGENT_ENABLED switch (plus this HANDOFF-only commit on top; see `git log -1`).
- Earlier today: `937d993` complete app + buddy + places, `8aa453c` escalation agent + guardian page + Groq.
