import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getAll, getOne, run, type ContactRow, type UserRow } from "../db.js";
import { fireAlert, formatTime, guardianUrl, sendContactRestored } from "../alerts.js";
import { notify } from "../notify/index.js";
import { authUser } from "./common.js";
import {
  createSession, hasAlert, ownSession, positionFields, recordPosition, sessionById, SUSPICION_MINUTES,
} from "../sessionStore.js";

const BATTERY_LOW_PERCENT = 10;

const startBody = z.object({
  // panic and medical sessions are only created by POST /panic, /keyword and /medical.
  kind: z.enum(["walk", "suspicion"]).default("walk"),
  destination: z.string().trim().max(120).optional(),
  timerMinutes: z.number().min(1).max(240).optional(),
  battery: z.number().int().min(0).max(100).optional(),
  inSafeZone: z.boolean().default(false),
});
const heartbeatBody = z.object({ ...positionFields, inSafeZone: z.boolean() });
// The phone checks the PIN locally and only tells the server which kind it was.
const endBody = z.object({ reason: z.enum(["cancel", "duress"]) });
const extendBody = z.object({ minutes: z.number().int().min(5).max(60).default(30) });

export async function sessionRoutes(app: FastifyInstance) {
  app.post("/sessions", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const body = startBody.parse(req.body ?? {});
    const now = Date.now();
    // One walk/suspicion at a time. Never ends panic, medical or duress sessions.
    run(
      "UPDATE sessions SET status = 'ended', ended_at = ? WHERE user_id = ? AND status = 'active' AND kind IN ('walk', 'suspicion')",
      now, user.id,
    );
    const s = createSession(user.id, body.kind, {
      destination: body.destination,
      timerEndsAt: body.timerMinutes ? now + Math.round(body.timerMinutes * 60_000) : null,
      expiresAt: body.kind === "suspicion" ? now + SUSPICION_MINUTES * 60_000 : null,
      battery: body.battery,
      inSafeZone: body.inSafeZone,
    }, now);
    return { sessionId: s.id, kind: s.kind, timerEndsAt: s.timer_ends_at, expiresAt: s.expires_at, guardianUrl: guardianUrl(s) };
  });

  app.post<{ Params: { id: string } }>("/sessions/:id/heartbeat", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const s = ownSession(req, reply, user);
    if (!s) return;
    const body = heartbeatBody.parse(req.body);
    if (s.status === "ended") return { ok: true, active: false };
    // Panic is her own request for help, so its location is kept even inside a safe zone.
    recordPosition(s, body, { evenInSafeZone: s.kind === "panic" });
    if (s.lost_contact) await sendContactRestored(sessionById(s.id)!);
    if (body.battery != null && body.battery <= BATTERY_LOW_PERCENT && !body.inSafeZone && !hasAlert(s.id, "battery_low")) {
      await fireAlert(sessionById(s.id)!, "battery_low");
    }
    // Identical answer for normal and duress sessions, so the phone never reveals duress.
    return { ok: true, active: true };
  });

  app.post<{ Params: { id: string } }>("/sessions/:id/extend", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const s = ownSession(req, reply, user);
    if (!s) return;
    if (s.kind !== "suspicion" || s.status !== "active") return reply.code(409).send({ error: "not a suspicion session" });
    const { minutes } = extendBody.parse(req.body ?? {});
    const expiresAt = Math.max(s.expires_at ?? 0, Date.now()) + minutes * 60_000;
    run("UPDATE sessions SET expires_at = ? WHERE id = ?", expiresAt, s.id);
    return { expiresAt };
  });

  app.post<{ Params: { id: string } }>("/sessions/:id/end", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const s = ownSession(req, reply, user);
    if (!s) return;
    const { reason } = endBody.parse(req.body);
    if (reason === "duress" && s.status !== "ended") {
      // Safety rule 7: same reply as a cancel, but alerts instantly and the session stays watched.
      run("UPDATE sessions SET status = 'duress', expires_at = NULL WHERE id = ?", s.id);
      await fireAlert(s, "duress");
    } else if (reason === "cancel" && s.status === "active") {
      const now = Date.now();
      run("UPDATE sessions SET status = 'ended', ended_at = ? WHERE id = ?", now, s.id);
      await tellContactsIfAlerted(user, s.id, now);
    }
    // A normal cancel can't end a duress session: once raised under duress, the alert stands.
    return { ok: true };
  });
}

// Only if an alert already went out, so contacts aren't left worrying. Real PIN only.
async function tellContactsIfAlerted(user: UserRow, sessionId: string, now: number) {
  const alerted = getOne<{ n: number }>("SELECT COUNT(*) AS n FROM alerts WHERE session_id = ?", sessionId)!.n > 0;
  if (!alerted) return;
  const contacts = getAll<ContactRow>("SELECT * FROM contacts WHERE user_id = ? AND tier = 'inner' ORDER BY position", user.id);
  const text = `SafeWalk update: ${user.name} ended her session with her PIN at ${formatTime(now)}.`;
  await Promise.all(contacts.map((c) => notify({ name: c.name, telegramChatId: c.telegram_chat_id }, text)));
}
