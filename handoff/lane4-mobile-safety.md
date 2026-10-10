# Lane 4: Mobile safety

Owner files: see `docs/LANES.md`. Only lane 4 edits this file.

## Current status
- Not started. Server endpoints for this lane are **planned** in `docs/API.md` (lane 1 builds them). Code against the contract; mock replies until they exist.

## In progress
- Nothing yet.

## Next steps
1. 5-minute speech-recognition spike on both phones (Android 14 and 16): `expo-speech-recognition` with `hi-IN` and `en-IN`, continuous, offline if `requiresOnDeviceRecognition` is supported. Record what works in this file.
2. Suspicion mode `uneasy.tsx` + `features/suspicion/`: `POST /sessions {kind:"suspicion"}`, 30 min auto-off with extend, keywords "help", "bachao" + one custom word, keep the last 10 phrases; on a hit call `POST /sessions/:id/keyword`, stop recognition, start panic.
3. Panic `features/panic/` + `(tabs)/sos.tsx`: `POST /panic` (works inside a safe zone), heartbeats every 5 s, 10 s audio chunks with `expo-audio` uploaded to `POST /sessions/:id/audio` (multipart, `seq`), offline queue on disk retried in order.
4. Help `(tabs)/help.tsx` + `features/help/`: helplines from `GET /helplines?state=` (show "Source" for each; cache offline), nearby police/hospitals from `GET /places/nearby` ("Source: Google Maps"), medical fast-dial (open `tel:<ambulance>` **immediately**, then `POST /medical`, show the address in large text), medical card editor (`PATCH /me {medicalCard}`).

## How to run
See `README.md` ("Run the app on a phone").

## Environment variables needed
None on the phone.

## Known issues and workarounds
- Speech recognition and recording can't use the microphone at the same time: stop recognition before starting the recorder (BRIEF F2).

## Needs from other lanes
- Lane 3: API client + server URL/token storage, current `sessionId`, `inSafeZone`, theme and components, tab layout containing `sos` and `help`, a Home link to `/uneasy`.

## Last commit
- (none yet)
