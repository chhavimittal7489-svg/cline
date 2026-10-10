import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getAll, getOne, medicalCardOf, run, type AudioChunkRow, type ContactRow, type LocationRow, type SessionRow,
  type UserRow,
} from "../db.js";
import { formatTime } from "../alerts.js";
import { log } from "../log.js";
import { notify } from "../notify/index.js";
import { addAgentEvent } from "../agent/events.js";

// Guardian page: family opens /g/<token> from the alert. No login; the token is the secret.
const ackBody = z.object({
  name: z.string().trim().min(1).max(60),
  contactCode: z.string().trim().max(12).optional(),
});

const byToken = (token: string) => getOne<SessionRow>("SELECT * FROM sessions WHERE guardian_token = ?", token);

const INVALID_PAGE = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
<body style="font-family:sans-serif;padding:2rem;background:#fbf4fa;color:#3b2148">
<h2>This link is not valid</h2><p>Ask your friend to send the SafeWalk link again.</p></body>`;

export async function guardianRoutes(app: FastifyInstance) {
  app.get<{ Params: { token: string } }>("/g/:token", async (req, reply) => {
    if (!byToken(req.params.token)) return reply.code(404).type("text/html").send(INVALID_PAGE);
    return reply.type("text/html").sendFile("guardian.html");
  });

  app.get<{ Params: { token: string } }>("/g/:token/data", async (req, reply) => {
    const s = byToken(req.params.token);
    if (!s) return reply.code(404).send({ error: "not found" });
    return guardianData(s, req.params.token);
  });

  // "I'm on it". The escalation agent stops once any ack exists.
  app.post<{ Params: { token: string } }>("/g/:token/ack", async (req, reply) => {
    const s = byToken(req.params.token);
    if (!s) return reply.code(404).send({ error: "not found" });
    const body = ackBody.parse(req.body ?? {});
    const contact = body.contactCode
      ? getOne<ContactRow>("SELECT * FROM contacts WHERE link_code = ? AND user_id = ?", body.contactCode.toUpperCase(), s.user_id)
      : undefined;
    const name = contact?.name ?? body.name;
    const now = Date.now();
    run("INSERT INTO acks (session_id, contact_id, name, at) VALUES (?, ?, ?, ?)", s.id, contact?.id ?? null, name, now);
    log.info(`ACK: ${name} is on it (session ${s.id})`);
    addAgentEvent(s.id, `${name} pressed "I'm on it". Escalation stopped.`, "info");
    // Tell the rest of the inner circle so nobody is left wondering.
    const user = getOne<UserRow>("SELECT * FROM users WHERE id = ?", s.user_id);
    const others = getAll<ContactRow>("SELECT * FROM contacts WHERE user_id = ? AND tier = 'inner'", s.user_id)
      .filter((c) => c.id !== contact?.id);
    const text = `SafeWalk update: ${name} is on it and is helping ${user?.name ?? "her"} (${formatTime(now)}).`;
    await Promise.all(others.map((c) => notify({ name: c.name, telegramChatId: c.telegram_chat_id }, text)));
    return { ok: true };
  });
}

function guardianData(s: SessionRow, token: string) {
  const user = getOne<UserRow>("SELECT * FROM users WHERE id = ?", s.user_id);
  const trail = getAll<LocationRow>(
    "SELECT lat, lng, accuracy, at FROM (SELECT * FROM locations WHERE session_id = ? ORDER BY at DESC LIMIT 200) ORDER BY at",
    s.id,
  );
  const alerts = getAll<{ type: string; created_at: number; message: string }>(
    "SELECT type, created_at, message FROM alerts WHERE session_id = ? ORDER BY created_at", s.id,
  );
  const acks = getAll<{ name: string; at: number }>("SELECT name, at FROM acks WHERE session_id = ? ORDER BY at", s.id);
  const audio = getAll<AudioChunkRow>("SELECT * FROM audio_chunks WHERE session_id = ? ORDER BY seq", s.id);
  const summary = getOne<{ text: string; created_at: number }>(
    "SELECT text, created_at FROM summaries WHERE session_id = ? ORDER BY created_at DESC LIMIT 1", s.id,
  );
  const events = getAll<{ at: number; kind: string; text: string }>(
    "SELECT at, kind, text FROM agent_events WHERE session_id = ? ORDER BY at", s.id,
  );
  const audioUrl = (seq: number) => `/g/${token}/audio/${seq}`;
  return {
    name: user?.name ?? "SafeWalk user",
    kind: s.kind,
    // Duress shows as active here: the family must see it (only the phone hides it).
    status: s.status === "ended" ? "ended" : "active",
    destination: s.destination,
    startedAt: s.created_at,
    endedAt: s.ended_at,
    battery: s.battery,
    inSafeZone: !!s.in_safe_zone,
    lastHeartbeatAt: s.last_heartbeat_at,
    lostContact: !!s.lost_contact,
    keyword: s.keyword,
    trail,
    alerts: alerts.map((a) => ({ type: a.type, at: a.created_at, message: a.message })),
    acks,
    agent: events,
    medicalCard: s.kind === "medical" && user ? medicalCardOf(user) : null,
    audio: audio.map((c) => ({
      seq: c.seq, startedAt: c.started_at, durationMs: c.duration_ms, url: audioUrl(c.seq), transcript: c.transcript,
    })),
    // Safety rule 4: always labelled, always linked to the original audio.
    summary: summary
      ? { text: summary.text, label: "AI summary — may contain errors", audioUrl: audio.length ? audioUrl(audio[0].seq) : null, at: summary.created_at }
      : null,
  };
}
