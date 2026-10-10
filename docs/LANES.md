# Lanes: who owns which files

Four laptops build at the same time. Each lane owns a fixed set of files and only edits those.
Only lane 1 edits this file. If something here is wrong or missing, write it under "Needs from other lanes" in your lane handoff file and tell your human.

| Lane | Name | Laptop / person | Handoff file |
|---|---|---|---|
| 1 | Server + agent (lead) | Yash's laptop | `handoff/lane1-server.md` |
| 2 | Guardian + places + buddy | _fill in_ | `handoff/lane2-guardian-buddy.md` |
| 3 | Mobile core | _fill in_ | `handoff/lane3-mobile-core.md` |
| 4 | Mobile safety | _fill in_ | `handoff/lane4-mobile-safety.md` |

## Lane 1: Server + agent (lead)

- `server/src/**`, **except** lane 2's files (`server/src/routes/guardian.ts`, `server/src/places/**`, `server/src/buddy/**`)
  - includes `server/src/app.ts`, `db.ts`, `config.ts`, `alerts.ts`, `watchdog.ts`, `notify/**`, `routes/users.ts`, `routes/sessions.ts`, `routes/common.ts`, `routes/panic.ts`, `routes/help.ts`
- `server/agent/**` (Cline SDK escalation agent and its tools)
- `server/package.json`, `server/package-lock.json`
- `.env.example`
- `data/**` (`data/helplines.json`)
- `docs/**` (this file and `docs/API.md`)
- `HANDOFF.md` (shared overview)
- `.clinerules/`
- `handoff/lane1-server.md`
- Also lane 1 (not in the original split, assigned here so they have an owner): `server/scripts/**`, `server/tsconfig.json`, `README.md`, `.gitignore`, `.clineignore`. `BRIEF.md` changes only with team agreement.

## Lane 2: Guardian + places + buddy

- `server/public/**` (guardian page HTML/JS/CSS; Leaflet is loaded from a CDN `<script>` tag, not npm)
- `server/src/routes/guardian.ts`
- `server/src/places/**` (Google Places; exports `findNearby()` for the agent, see `docs/API.md`)
- `server/src/buddy/**`
- `mobile/src/app/buddy.tsx`
- `mobile/src/features/buddy/**`
- `handoff/lane2-guardian-buddy.md`

## Lane 3: Mobile core

- `mobile/src/app/_layout.tsx`
- `mobile/src/app/(tabs)/_layout.tsx`
- `mobile/src/app/(tabs)/index.tsx` (Home)
- `mobile/src/app/(tabs)/walk.tsx`
- `mobile/src/app/(tabs)/rise.tsx`
- `mobile/src/app/zones.tsx` (safe zones)
- `mobile/src/lib/**` (API client, token/server URL storage, heartbeat + location loop, safe-zone state)
- `mobile/src/theme/**`
- `mobile/src/components/**`
- `mobile/package.json`, `mobile/package-lock.json`
- `mobile/app.json`, `mobile/eas.json`
- `handoff/lane3-mobile-core.md`
- Also lane 3 (not in the original split, assigned here so they have an owner): `mobile/src/app/index.tsx` (current placeholder; delete it when the tabs land), `mobile/app.config.ts`, `mobile/tsconfig.json`, `mobile/assets/**`, `mobile/AGENTS.md`, `mobile/.gitignore`, and new route files for settings / onboarding / contacts (`mobile/src/app/<name>.tsx`). Tell lane 1 the file names so this list stays exact.

## Lane 4: Mobile safety

- `mobile/src/app/(tabs)/sos.tsx`
- `mobile/src/app/(tabs)/help.tsx`
- `mobile/src/app/uneasy.tsx` (suspicion mode)
- `mobile/src/features/suspicion/**`
- `mobile/src/features/panic/**`
- `mobile/src/features/help/**` (helplines, nearby help, medical fast-dial, medical card editor)
- `handoff/lane4-mobile-safety.md`

## Everyone: read only

`BRIEF.md`, `UI_reference/**`, `docs/**`, and every file owned by another lane.

## Rules

1. **Only edit files your lane owns.** Importing from another lane's module is fine (lane 2 uses `authUser`, `notify` and the `db.ts` helpers; lanes 2 and 4 use lane 3's API client). Editing it is not.
2. **New files only inside your own folders.**
3. **Need a change in another lane's file?** Write it under "Needs from other lanes" in **your** lane handoff file and tell your human, who tells the other lane.
4. **No new libraries with native code.** The installed APK already contains every native module: dev-client, expo-location + expo-task-manager, expo-audio, expo-speech-recognition, expo-battery, expo-secure-store, async-storage, react-native-maps, slider, expo-image-picker, expo-file-system, expo-linking. A new native module means a new EAS build and reinstalling on every phone. The dialler opens with `Linking.openURL("tel:108")` and needs no library.
5. **No new JS libraries without asking.** Server multipart uploads use `@fastify/multipart` (already installed; register it inside your own plugin).
6. **Lane 2 never edits `db.ts` or `config.ts`.** It creates its own tables with `CREATE TABLE IF NOT EXISTS` in its own modules and reads its own env vars (`GOOGLE_MAPS_API_KEY`, `INSTITUTE_EMAIL_DOMAIN`) from `process.env`. It may read lane 1's tables (columns listed in `docs/API.md`) and insert rows into `acks`.
7. **Nobody needs to touch `server/src/app.ts`.** Every lane's Fastify plugin is already registered: `routes/panic.ts`, `routes/help.ts` (lane 1); `routes/guardian.ts`, `places/routes.ts`, `buddy/routes.ts` (lane 2). Add routes inside your plugin.
8. **The HTTP contract is `docs/API.md`.** Code against it even before the server side exists. Only lane 1 changes it; ask through "Needs from other lanes".
9. **Git:** commit only your own paths (`git add <your paths>`, not `git add -A`). Always `git pull --rebase` before `git push`. Never force-push. If a conflict is in another lane's file, never resolve it by dropping their changes: stop (`git rebase --abort`) and ask.
10. **Order:** lanes run phases in parallel. Inside a lane, keep the `BRIEF.md` phase order.

## Cross-lane interfaces at a glance

| Provider | What | Used by |
|---|---|---|
| Lane 1 | HTTP API in `docs/API.md` (sessions, panic, audio, keyword, medical, helplines, timeline) | 2, 3, 4 |
| Lane 1 | DB tables + `getOne/getAll/run` (`db.ts`), `authUser` (`routes/common.ts`), `notify` (`notify/index.ts`), `config.publicBaseUrl` | 2 |
| Lane 1 | `GET /g/:token/audio/:seq` (audio files for the guardian page) | 2 |
| Lane 2 | `findNearby()` in `server/src/places/nearby.ts` (agent tool `find_nearby`) | 1 |
| Lane 2 | `GET /places/nearby` | 4 |
| Lane 2 | `/g/:token` page + `POST /g/:token/ack` (writes `acks`, read by the agent) | 1 (agent) |
| Lane 3 | API client, server URL + token storage, heartbeat/location loop, safe-zone state (`inSafeZone`), theme, components, tab layout with SOS + Help tabs, Home links to `/uneasy` and `/buddy` | 2, 4 |
