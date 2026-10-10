import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const dbFile = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "safewalk.db");
const db = new DatabaseSync(dbFile);
db.exec("PRAGMA busy_timeout = 3000;");
export const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export let failures = 0;
export function check(label: string, ok: boolean, detail: unknown = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  -> ${JSON.stringify(detail)}`}`);
}

export async function call(method: string, url: string, token?: string, body?: unknown) {
  const headers: Record<string, string> = {};
  if (body) headers["content-type"] = "application/json";
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(BASE + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, body: (await res.json()) as any };
}

// Read-only peeks at the server's DB to verify what was (not) sent.
export const alertsFor = (sessionId: string) =>
  db.prepare("SELECT type, message FROM alerts WHERE session_id = ? ORDER BY created_at").all(sessionId) as {
    type: string;
    message: string;
  }[];
export const sessionRow = (id: string) => db.prepare("SELECT * FROM sessions WHERE id = ?").get(id) as any;
export const locationCount = (id: string) =>
  (db.prepare("SELECT COUNT(*) AS n FROM locations WHERE session_id = ?").get(id) as { n: number }).n;

export async function newUser(name: string): Promise<string> {
  const u = await call("POST", "/users", undefined, { name });
  await call("POST", "/contacts", u.body.token, { name: "Mum" });
  await call("POST", "/contacts", u.body.token, { name: "Riya", tier: "wider" });
  return u.body.token;
}

export const alertCount = (sessionId: string, type: string) =>
  alertsFor(sessionId).filter((a) => a.type === type).length;

// Test-only write: pretend time has passed (e.g. suspicion mode's 30 min auto-off).
export const setSessionField = (id: string, column: "expires_at", value: number) =>
  db.prepare(`UPDATE sessions SET ${column} = ? WHERE id = ?`).run(value, id);

// Multipart upload of one panic audio chunk, like the phone does.
export async function uploadChunk(token: string, id: string, seq: number, bytes: Uint8Array<ArrayBuffer>, opts: { withFile?: boolean } = {}) {
  const form = new FormData();
  form.append("seq", String(seq));
  form.append("startedAt", String(Date.now()));
  form.append("durationMs", "10000");
  if (opts.withFile !== false) form.append("audio", new Blob([bytes], { type: "audio/mp4" }), `chunk-${seq}.m4a`);
  const res = await fetch(`${BASE}/sessions/${id}/audio`, { method: "POST", headers: { authorization: `Bearer ${token}` }, body: form });
  return { status: res.status, body: (await res.json()) as any };
}

export async function getBytes(url: string) {
  const res = await fetch(BASE + url);
  return { status: res.status, type: res.headers.get("content-type"), bytes: new Uint8Array(await res.arrayBuffer()) };
}

// Guwahati coordinates (demo location).
export const heartbeat = (token: string, id: string, extra: object = {}) =>
  call("POST", `/sessions/${id}/heartbeat`, token, { lat: 26.1445, lng: 91.7362, battery: 64, inSafeZone: false, ...extra });
