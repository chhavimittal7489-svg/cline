import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import * as Battery from "expo-battery";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { api } from "./api";
import { currentFix } from "./location";
import { KEYS } from "./storage";
import { loadZones, zoneAt } from "./zones";

// Heartbeats: every 15 s (5 s in panic). A JS interval runs while the app is open; a
// background location task (foreground-service notification) keeps them going when the
// screen is off. If they stop for 45 s, the SERVER fires the dead man's switch.
const TASK = "safewalk-location";
let timer: ReturnType<typeof setInterval> | null = null;
let lastSent = 0;

async function activeId(): Promise<string | null> {
  const raw = await AsyncStorage.getItem(KEYS.activeSession);
  return raw ? (JSON.parse(raw)?.sessionId ?? null) : null;
}

async function send(body: object) {
  const id = await activeId();
  if (!id) return;
  try {
    const r = await api.post<{ active: boolean }>(`/sessions/${id}/heartbeat`, body, 8000);
    lastSent = Date.now();
    if (!r.active) {
      // Ended on the server (e.g. suspicion auto-off after 30 min): stop here too.
      const { setActive } = await import("./session");
      await setActive(null);
    }
  } catch {
    // offline: the next tick retries; the server will raise lost contact if this lasts 45 s
  }
}

async function beat() {
  const f = await currentFix();
  await send({ lat: f.lat, lng: f.lng, accuracy: f.accuracy, battery: f.battery, inSafeZone: f.inSafeZone });
}

TaskManager.defineTask(TASK, async ({ data, error }) => {
  if (error || !data) return;
  const loc = (data as { locations?: Location.LocationObject[] }).locations?.at(-1);
  if (!loc || Date.now() - lastSent < 4000) return;
  const { latitude: lat, longitude: lng, accuracy } = loc.coords;
  const inSafeZone = !!zoneAt(await loadZones(), lat, lng);
  let battery: number | undefined;
  try {
    battery = Math.round((await Battery.getBatteryLevelAsync()) * 100);
  } catch { /* ignore */ }
  await send({ lat, lng, accuracy: accuracy ?? undefined, battery, inSafeZone });
});

export function startHeartbeat(seconds: number) {
  if (timer) clearInterval(timer);
  void beat();
  timer = setInterval(() => void beat(), seconds * 1000);
  void startBackground(seconds);
}

export function stopHeartbeat() {
  if (timer) clearInterval(timer);
  timer = null;
  void Location.hasStartedLocationUpdatesAsync(TASK)
    .then((on) => (on ? Location.stopLocationUpdatesAsync(TASK) : undefined))
    .catch(() => undefined);
}

async function startBackground(seconds: number) {
  try {
    const fg = await Location.getForegroundPermissionsAsync();
    if (fg.status !== "granted") return;
    if (await Location.hasStartedLocationUpdatesAsync(TASK)) await Location.stopLocationUpdatesAsync(TASK);
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.High,
      timeInterval: seconds * 1000,
      distanceInterval: 0,
      foregroundService: {
        notificationTitle: "SafeWalk is with you",
        notificationBody: "Sharing your location with your circle until you end the session.",
        notificationColor: "#8B5CF6",
      },
    });
  } catch {
    // Background updates unavailable (permission): the foreground interval still runs.
  }
}
