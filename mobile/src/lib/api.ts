import AsyncStorage from "@react-native-async-storage/async-storage";
import { KEYS, secure } from "./storage";

// Thin client for the server contract in docs/API.md.
export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function serverUrl(): Promise<string> {
  return ((await AsyncStorage.getItem(KEYS.serverUrl)) ?? "").replace(/\/+$/, "");
}

async function request<T>(method: string, path: string, body?: unknown, timeoutMs = 12_000): Promise<T> {
  const base = await serverUrl();
  if (!base) throw new ApiError(0, "Set the server address in Settings first");
  const token = await secure.get("token");
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(base + path, { method, headers, body: payload, signal: ctrl.signal });
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`);
    return data as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(0, "Can't reach the SafeWalk server");
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown, timeoutMs?: number) => request<T>("POST", path, body ?? {}, timeoutMs),
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: <T>(path: string) => request<T>("DELETE", path),
};

// ---- Types (docs/API.md) ----
export interface Contact {
  id: string; name: string; tier: "inner" | "wider"; position: number;
  linkCode: string; linkUrl: string | null; linked: boolean;
}
export interface MedicalCard {
  bloodGroup?: string; allergies?: string; conditions?: string; medications?: string;
  emergencyNotes?: string; homeAddress?: string;
}
export interface Me {
  id: string; name: string; escalationWaitSeconds: number; medicalCard: MedicalCard | null; contacts: Contact[];
}
export interface StartSession {
  sessionId: string; kind: string; timerEndsAt: number | null; expiresAt: number | null; guardianUrl: string;
}
export interface PanicReply {
  ok: boolean; sessionId: string; kind: string; guardianUrl: string; chunkSeconds: number; heartbeatSeconds: number;
}
export interface TimelineItem { at: number; kind: "alert" | "agent" | "ack" | "info"; text: string }
export interface SessionStatus {
  sessionId: string; kind: string; status: "active" | "ended"; startedAt: number;
  timerEndsAt: number | null; expiresAt: number | null; chunksReceived: number; timeline: TimelineItem[];
}
export interface Helpline { number: string; purpose: string; coverage: string; sourceUrl: string; dateVerified: string }
export interface Helplines { state: string | null; ambulance: Helpline | null; helplines: Helpline[] }
export interface Place {
  placeId: string; name: string; address: string | null; phone: string | null;
  lat: number; lng: number; distanceMeters: number; mapsUrl: string;
}
