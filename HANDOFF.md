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

## Current status
- **Phase 0 done.** Server boots, `/health` works locally and through the cloudflared tunnel.
- **Phase 1 server done** (sessions, timer, duress, 45 s dead man's switch, fixed-template alerts, Telegram/console notifier, Telegram contact linking). `npm run smoke` 20/20 PASS. Details in `handoff/lane1-server.md`, endpoints in `docs/API.md`.
- **Parallel setup done:** lanes, API contract, lane handoff files, stub Fastify plugins for every lane registered in `server/src/app.ts`.
- **Phase 1 mobile in progress** (lane 3).
- **Dev build #2** APK, installed on both demo phones (Android 14 and Android 16): https://expo.dev/artifacts/eas/kf7f558I2teZ6wesg_W6sIlb1z9UU6nZBNpa6DjUPVU.apk (build page: https://expo.dev/accounts/astra-yages/projects/mobile/builds/5045df25-222e-42a7-912d-461c25b335ff). Contains every native module; JS-only changes need no rebuild.
- Keys checked by lane 1: Telegram bot (`getMe` OK), Cline API (`anthropic/claude-haiku-5.5` replied), Google Places (New) `searchNearby` OK.

## How to run
See `README.md` (fresh-laptop setup, server, tunnel, phone, smoke test).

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
- **Guardian links (`/g/...`) 404** until lane 2 builds the page.
- **Google Maps key is unrestricted** (hackathon shortcut). Restrict it after the demo.

## Last commit
- See `git log -1`. Recorded in `handoff/lane1-server.md` / this file at the end of each lane 1 task.
