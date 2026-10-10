import { Linking } from "react-native";
import { api, type Helplines } from "@/lib/api";
import { currentFix, reverseGeocode } from "@/lib/location";
import { fixBody, loadActive, setActive } from "@/lib/session";
import { getJson, KEYS, setJson } from "@/lib/storage";

// Helplines from the server's verified list, cached for offline use (rule 3).
export async function loadHelplines(state?: string): Promise<Helplines | null> {
  try {
    const h = await api.get<Helplines>(`/helplines${state ? `?state=${encodeURIComponent(state)}` : ""}`);
    await setJson(KEYS.helplines, h);
    return h;
  } catch {
    return getJson<Helplines | null>(KEYS.helplines, null);
  }
}

// Medical fast-dial: open the dialler FIRST (never wait for the network), then tell the circle.
export async function medicalFastDial(): Promise<{ address?: string; number: string }> {
  const cached = await getJson<Helplines | null>(KEYS.helplines, null);
  const number = cached?.ambulance?.number ?? "112";
  void Linking.openURL(`tel:${number}`);
  const fix = await currentFix();
  const geo = await reverseGeocode(fix.lat, fix.lng);
  const s = await loadActive();
  try {
    const r = await api.post<{ sessionId: string; guardianUrl: string; address: string | null }>("/medical", {
      sessionId: s?.sessionId, ...fixBody(fix), address: geo.address, state: geo.state,
    });
    if (!s || s.sessionId !== r.sessionId) {
      await setActive({ sessionId: r.sessionId, kind: "medical", guardianUrl: r.guardianUrl, startedAt: Date.now(), timerEndsAt: null, expiresAt: null });
    }
  } catch { /* the call is already open; the circle message is best effort */ }
  return { address: geo.address ?? (fix.lat != null ? `${fix.lat.toFixed(5)}, ${fix.lng!.toFixed(5)}` : undefined), number };
}
