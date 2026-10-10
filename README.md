# SafeWalk

Android personal-safety app (Expo) + Node server (Fastify) + guardian web page. See `BRIEF.md` for the product, `HANDOFF.md` for current status.

## Repo layout

- `mobile/` — Expo SDK 57 app (TypeScript, Expo Router, routes in `mobile/src/app/`)
- `server/` — Fastify API, timers, dead man's switch, storage (`server/src/`)
- `server/agent/` — Cline SDK escalation agent and its tools
- `server/public/` — guardian link page
- `data/helplines.json` — verified helpline numbers (every entry has a source URL)

## Fresh laptop setup (Windows, PowerShell)

### 1. Install once

- **Node.js 22.13 or newer** (`node --version`). Nothing else system-wide is required.
- **Git**.
- On the demo phones: install the SafeWalk development build APK (link in `HANDOFF.md`, or the latest finished build at https://expo.dev/accounts/astra-yages/projects/mobile/builds).

### 2. Clone and install

```powershell
git clone https://github.com/chhavimittal7489-svg/cline.git
cd cline
cd server; npm ci; cd ..
cd mobile; npm ci; cd ..
```

Then download the `cloudflared` tunnel binary once (npm 11 blocks the package's own install script, so do it by hand; it lands inside `server/node_modules`, nothing system-wide):

```powershell
cd server; node node_modules\cloudflared\lib\cloudflared.js bin install; cd ..
```

### 3. Fill `.env`

```powershell
Copy-Item .env.example server\.env
notepad server\.env
```

Values are in the team's private chat. Every variable is explained in `.env.example`. Never commit `server/.env`.

### 4. Run the server

```powershell
cd server
npm run dev
```

Check: open http://localhost:3000/health and you should see `{"ok":true,...}`.

The database is created automatically at `server/data/safewalk.db` (gitignored). Delete that file to start fresh.

**Telegram:** only ONE running server may use the bot token at a time (Telegram returns `409 Conflict` otherwise). If two laptops run the server, set `NOTIFY_PROVIDER=console` and leave `TELEGRAM_BOT_TOKEN` empty on the second one.

### 5. Start the public tunnel (second terminal)

```powershell
cd server
npm run tunnel
```

Copy the `https://<random>.trycloudflare.com` URL it prints, then:

1. Put it in `server/.env` as `PUBLIC_BASE_URL=...` and restart the server (guardian links use it).
2. Open `<tunnel-url>/health` on a phone using mobile data to confirm it works.

The URL changes every time the tunnel restarts. Repeat both steps whenever that happens.

### 6. Run the app on a phone

1. The phone must have the SafeWalk **development build** installed (step 1). Expo Go will not work.
2. Put the laptop and phone on the **same Wi-Fi / hotspot**.
3. Start the bundler:

   ```powershell
   cd mobile
   npx expo start --dev-client
   ```

4. Open SafeWalk on the phone and scan the QR code or pick the laptop from the list.
5. If the phone can't reach the laptop (some networks block it), use `npx expo start --dev-client --tunnel`.

## Running next to another copy of this project (same laptop)

This folder uses its own ports, so it never clashes with `C:\dev\Cline hackathon - copy` (server 3000, bundler 8081):

| What | This folder | The copy |
|---|---|---|
| Server | `PORT=4000` in `server/.env` | 3000 |
| App bundler | `npm run phone` → port 8082 | 8081 |
| Tunnel | `npm run tunnel` follows `PORT` automatically | — |

**Telegram:** both copies use the same bot token, and Telegram lets only ONE server read the bot's messages. So here `TELEGRAM_POLLING=false`: this server still **sends** alerts, but contacts pressing **Start** are linked by whichever server polls. For a full test of contact linking, either stop the copy and set `TELEGRAM_POLLING=true`, or create a second bot with @BotFather and put its token/username in this `server/.env`.

## Demo day: run everything from this laptop (about 5 minutes)

1. **Terminal 1, server:** `cd server; npm run dev`. The log should say `Notifier: telegram` and `Escalation agent: on (cline / anthropic/claude-haiku-5.5)`.
2. **Terminal 2, tunnel:** `cd server; npm run tunnel`. Copy the `https://….trycloudflare.com` URL, put it in `server/.env` as `PUBLIC_BASE_URL=…`, and restart terminal 1 (Ctrl+C, then `npm run dev`).
3. **Terminal 3, app bundler:** `cd mobile; npm run phone` (port 8082). Phone and laptop on the **same Wi-Fi/hotspot**. Open SafeWalk on the phone → "Enter URL manually" → `http://<laptop-IP>:8082` (find the IP with `ipconfig`, "IPv4 Address"), or scan the QR code.
4. **Phone A (Priya):** Home → ⚙ Settings → server address = the tunnel URL, name, PIN, duress PIN, escalation wait 1 min → Save. Add contacts (`+ Inner`) for Mum and a friend. Use **Share link** to send each person their Telegram link; they press **Start**. Tap **Refresh linked status** until both say "Telegram linked".
5. **Private zones:** Home → Private zones → tap the map on the hostel → Save zone.
6. **Phone B:** same Settings with another name (for the walking buddy demo). For the buddy email code, look in terminal 1 for `buddy code for …`.

What each demo step uses: Walk tab (timer, PIN, duress PIN), SOS tab (panic + audio), Home → "I feel uneasy" (say "bachao"), Help tab (medical fast-dial, helplines, nearby police/hospitals), Home → "Find a walking buddy". Family opens the live link from Telegram and presses "I'm on it". For the "lost contact" step, switch phone A to airplane mode for 45 s.

## Building a new development APK (only when native config changes)

Only needed after adding a native library or changing `app.json` plugins/permissions. JS changes don't need a rebuild.

```powershell
cd mobile
npx eas-cli@latest login            # once per laptop, team Expo account
npx eas-cli@latest build -p android --profile development
```

The Google Maps key is stored as the EAS environment variable `GOOGLE_MAPS_API_KEY` (environments: development, preview). It is injected by `mobile/app.config.ts` and is never committed. To set it on a new Expo project:

```powershell
npx eas-cli@latest env:create --name GOOGLE_MAPS_API_KEY --value <KEY> --environment development --environment preview --visibility sensitive
```

## Checks

```powershell
cd server; npm run typecheck
cd mobile; npx tsc --noEmit; npx expo-doctor
```

### Server end-to-end smoke test (Phase 1)

Checks walk start, timer expiry alert, duress PIN, the dead man's switch, safe-zone behaviour and cancel. It takes about 75 s. Terminal 1:

```powershell
cd server
$env:NOTIFY_PROVIDER='console'; $env:HEARTBEAT_TIMEOUT_SECONDS='10'; $env:TELEGRAM_BOT_TOKEN=''; npm start
```

Terminal 2:

```powershell
cd server; npm run smoke
```

All lines should say `PASS`. The alert texts appear in terminal 1 as `[console notify]`.

### Server smoke test for keyword, panic, audio, medical, helplines, battery, status

Same terminal 1 as above, then in terminal 2 (about 10 s):

```powershell
cd server; npm run smoke:2
```

If the server runs on another port, set `$env:SMOKE_BASE_URL='http://localhost:<port>'` first. Test audio files land in `server/data/audio/` (gitignored).

Guardian page, "I'm on it", Google Places and walking buddy: start the server with `$env:AGENT_ENABLED='false'` as well (so the test doesn't spend Cline credits), then `npm run smoke:3`.
