import { randomUUID } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { getOne, run, type SessionKind, type SessionRow, type UserRow } from "./db.js";
import { newToken } from "./routes/common.js";

export const SUSPICION_MINUTES = 30;
export const PANIC_CHUNK_SECONDS = 10;
export const PANIC_HEARTBEAT_SECONDS = 5;

// Position fields the phone sends with heartbeats, keyword hits, panic and medical requests.
// Safety rule 5: only a boolean inSafeZone, never zone coordinates.
export const positionFields = {
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  accuracy: z.number().min(0).optional(),
  battery: z.number().int().min(0).max(100).optional(),
  inSafeZone: z.boolean().default(false),
};

export interface Position {
  lat?: number;
  lng?: number;
  accuracy?: number;
  battery?: number;
  inSafeZone: boolean;
}

export const sessionById = (id: string) => getOne<SessionRow>("SELECT * FROM sessions WHERE id = ?", id);

export function ownSession(req: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply, user: UserRow) {
  const s = getOne<SessionRow>("SELECT * FROM sessions WHERE id = ? AND user_id = ?", req.params.id, user.id);
  if (!s) reply.code(404).send({ error: "session not found" });
  return s;
}

export function hasAlert(sessionId: string, type: string): boolean {
  return !!getOne("SELECT 1 FROM alerts WHERE session_id = ? AND type = ? LIMIT 1", sessionId, type);
}

interface NewSession {
  destination?: string | null;
  timerEndsAt?: number | null;
  expiresAt?: number | null;
  battery?: number | null;
  inSafeZone?: boolean;
}

export function createSession(userId: string, kind: SessionKind, opts: NewSession = {}, now = Date.now()): SessionRow {
  const id = randomUUID();
  run(
    `INSERT INTO sessions (id, user_id, kind, status, destination, guardian_token, timer_ends_at, expires_at,
       in_safe_zone, battery, last_heartbeat_at, created_at)
     VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, userId, kind, opts.destination ?? null, newToken(12), opts.timerEndsAt ?? null, opts.expiresAt ?? null,
    opts.inSafeZone ? 1 : 0, opts.battery ?? null, now, now,
  );
  return sessionById(id)!;
}

// A sign of life from the phone. Location is not stored inside a safe zone (rule 6),
// except when the user herself asked for help (panic, keyword, medical): those always work.
export function recordPosition(s: SessionRow, p: Position, opts: { evenInSafeZone?: boolean } = {}, now = Date.now()) {
  const store = p.lat != null && p.lng != null && (!p.inSafeZone || opts.evenInSafeZone);
  if (store) {
    run("INSERT INTO locations (session_id, lat, lng, accuracy, at) VALUES (?, ?, ?, ?, ?)",
      s.id, p.lat!, p.lng!, p.accuracy ?? null, now);
  }
  run(
    "UPDATE sessions SET last_heartbeat_at = ?, in_safe_zone = ?, battery = COALESCE(?, battery), lost_contact = 0 WHERE id = ?",
    now, p.inSafeZone ? 1 : 0, p.battery ?? null, s.id,
  );
}

// Panic, keyword and medical: reuse her open session (same guardian link) or start a new one.
// Never refuses: an unknown or ended session id just means a fresh session. A duress session
// is not reused (it stays watched on its own); its timeline is hidden from the phone (rule 7),
// so a new emergency gets a session whose alerts she can see.
export function openOrUpgrade(user: UserRow, sessionId: string | undefined, kind: "panic" | "medical", p: Position): SessionRow {
  const open = sessionId
    ? getOne<SessionRow>("SELECT * FROM sessions WHERE id = ? AND user_id = ? AND status = 'active'", sessionId, user.id)
    : undefined;
  if (!open) return createSession(user.id, kind, { battery: p.battery, inSafeZone: p.inSafeZone });
  // Panic outranks medical: a panic session is never turned into a medical one.
  // expires_at is cleared so suspicion mode's auto-off can never end an emergency.
  const newKind = open.kind === "panic" ? "panic" : kind;
  run("UPDATE sessions SET kind = ?, expires_at = NULL WHERE id = ?", newKind, open.id);
  return sessionById(open.id)!;
}
