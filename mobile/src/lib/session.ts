import { useEffect, useState } from "react";
import { api, type PanicReply, type StartSession } from "./api";
import { currentFix, type Fix } from "./location";
import { getJson, KEYS, setJson } from "./storage";
import { startHeartbeat, stopHeartbeat } from "./heartbeat";

// The one open session on this phone (walk, suspicion, panic or medical).
export interface ActiveSession {
  sessionId: string;
  kind: "walk" | "suspicion" | "panic" | "medical";
  guardianUrl: string;
  startedAt: number;
  timerEndsAt: number | null;
  expiresAt: number | null;
  destination?: string;
}

type Listener = (s: ActiveSession | null) => void;
let current: ActiveSession | null = null;
const listeners = new Set<Listener>();
let loaded = false;

export async function loadActive(): Promise<ActiveSession | null> {
  if (!loaded) {
    current = await getJson<ActiveSession | null>(KEYS.activeSession, null);
    loaded = true;
  }
  return current;
}

export async function setActive(s: ActiveSession | null) {
  current = s;
  loaded = true;
  await setJson(KEYS.activeSession, s);
  listeners.forEach((l) => l(s));
  if (s) startHeartbeat(s.kind === "panic" ? 5 : 15);
  else stopHeartbeat();
}

export function useActiveSession(): ActiveSession | null {
  const [s, setS] = useState<ActiveSession | null>(current);
  useEffect(() => {
    listeners.add(setS);
    void loadActive().then(setS);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}

export async function startSession(kind: "walk" | "suspicion", opts: { destination?: string; timerMinutes?: number }) {
  const fix = await currentFix();
  const r = await api.post<StartSession>("/sessions", {
    kind, destination: opts.destination || undefined, timerMinutes: opts.timerMinutes, battery: fix.battery, inSafeZone: fix.inSafeZone,
  });
  await setActive({
    sessionId: r.sessionId, kind, guardianUrl: r.guardianUrl, startedAt: Date.now(),
    timerEndsAt: r.timerEndsAt, expiresAt: r.expiresAt, destination: opts.destination,
  });
  return r;
}

// Phone checks the PIN locally; the server reply is identical for cancel and duress.
export async function endSession(reason: "cancel" | "duress") {
  const s = await loadActive();
  await setActive(null); // the screen shows "cancelled" immediately either way (rule 7)
  if (!s) return;
  for (let i = 0; i < 3; i++) {
    try {
      await api.post(`/sessions/${s.sessionId}/end`, { reason });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}

const fixBody = (f: Fix) => ({ lat: f.lat, lng: f.lng, accuracy: f.accuracy, battery: f.battery, inSafeZone: f.inSafeZone });

// Panic button / keyword: always works, also in a safe zone (rule 6).
export async function triggerPanic(keyword?: { word: string; snippets: { text: string; at: number }[] }) {
  const s = await loadActive();
  const fix = await currentFix();
  const r = keyword && s
    ? await api.post<PanicReply>(`/sessions/${s.sessionId}/keyword`, { keyword: keyword.word, snippets: keyword.snippets, ...fixBody(fix) })
    : await api.post<PanicReply>("/panic", { sessionId: s?.sessionId, ...fixBody(fix) });
  await setActive({
    sessionId: r.sessionId, kind: "panic", guardianUrl: r.guardianUrl,
    startedAt: s?.sessionId === r.sessionId ? s.startedAt : Date.now(), timerEndsAt: null, expiresAt: null,
    destination: s?.destination,
  });
  return r;
}

export { fixBody };
