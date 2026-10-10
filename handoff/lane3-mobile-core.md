# Lane 3: Mobile core

Owner files: see `docs/LANES.md`. Only lane 3 edits this file.

## Current status
- App skeleton in progress on the lane 3 laptop (not yet pushed when this file was created). On `main`: placeholder `mobile/src/app/index.tsx` and a Stack `_layout.tsx`.
- Dev build #2 APK is installed on both demo phones (Android 14 and Android 16). It contains every native module; JS changes need no rebuild.

## In progress
- Tab skeleton + theme (lane 3 laptop). Fill in exactly where you stopped.

## Next steps
1. Tabs layout `(tabs)/_layout.tsx`: Home / Walk / SOS (centre, coral) / Help / Rise (Rise is an empty placeholder for now; team said to ignore it). Theme in `mobile/src/theme/` (pink/lilac palette, serif headlines, white frosted cards, dark pill buttons; mock `UI_reference/general app UI/design 2/WhatsApp Image 2026-10-10 at 2.45.09 PM.jpeg`). Delete the placeholder `src/app/index.tsx` when the tabs land.
2. `mobile/src/lib/`: API client for `docs/API.md` (server URL + token in SecureStore), settings/onboarding (server URL, name, PIN, duress PIN, contacts with Telegram link share, escalation-wait slider 1–15 min). Tell lane 1 the new route file names.
3. Walk screen: timer, PIN / duress PIN (identical "Walk cancelled" screen for both), heartbeat every 15 s with location + battery (background location with foreground service), `inSafeZone` from local state.
4. Safe zones (`zones.tsx`): draw circles on a map (50–500 m), stored only on the phone (AsyncStorage). Never send coordinates (rule 5). Expose `inSafeZone` for lanes 2 and 4.
5. Home links to `/uneasy` (lane 4) and `/buddy` (lane 2); "Stay with me" alert timeline from `GET /sessions/:id/status`.

## How to run
See `README.md` ("Run the app on a phone"). Point the app at your own server or lane 1's tunnel URL.

## Environment variables needed
None on the phone. The server URL is entered in Settings. The Maps key is baked into the APK (EAS env var).

## Known issues and workarounds
- Background location with a foreground service needs foreground location permission and the notification permission (Android 13+). Background ("allow all the time") permission is only needed without the foreground service.

## Needs from other lanes
- (none yet)

## Last commit
- (none yet)
