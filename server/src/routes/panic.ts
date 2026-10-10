import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { fireAlert, guardianUrl } from "../alerts.js";
import { run, type SessionRow } from "../db.js";
import { authUser } from "./common.js";
import { audioRoutes } from "./audio.js";
import { sessionStatus } from "./status.js";
import {
  hasAlert, openOrUpgrade, ownSession, PANIC_CHUNK_SECONDS, PANIC_HEARTBEAT_SECONDS, positionFields,
  recordPosition, sessionById,
} from "../sessionStore.js";

// Lane 1: keyword hit, panic button, audio chunks, session status timeline, guardian audio.
// Contract: docs/API.md "Suspicion mode, keyword, panic". All first alerts are fixed templates (rule 1).

const keywordBody = z.object({
  keyword: z.string().trim().min(1).max(40),
  snippets: z.array(z.object({ text: z.string().max(300), at: z.number() })).max(10).default([]),
  ...positionFields,
});
const panicBody = z.object({ sessionId: z.string().max(64).optional(), ...positionFields });

const panicReply = (s: SessionRow) => ({
  ok: true, sessionId: s.id, kind: s.kind, guardianUrl: guardianUrl(s),
  chunkSeconds: PANIC_CHUNK_SECONDS, heartbeatSeconds: PANIC_HEARTBEAT_SECONDS,
});

export async function panicRoutes(app: FastifyInstance) {
  await app.register(audioRoutes); // POST /sessions/:id/audio, GET /g/:token/audio/:seq

  // Keyword heard by on-device speech recognition. Instant template alert, also inside a
  // safe zone (rule 6). Never refuses: an ended or unknown session id starts a new panic session.
  app.post<{ Params: { id: string } }>("/sessions/:id/keyword", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const body = keywordBody.parse(req.body);
    const s = openOrUpgrade(user, req.params.id, "panic", body);
    run("UPDATE sessions SET keyword = ?, snippets = ? WHERE id = ?", body.keyword, JSON.stringify(body.snippets), s.id);
    recordPosition(s, body, { evenInSafeZone: true });
    if (!hasAlert(s.id, "keyword")) await fireAlert(sessionById(s.id)!, "keyword", { keyword: body.keyword });
    return panicReply(sessionById(s.id)!);
  });

  // Panic button. Always works, also inside a safe zone (rule 6).
  app.post("/panic", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const body = panicBody.parse(req.body ?? {});
    const s = openOrUpgrade(user, body.sessionId, "panic", body);
    recordPosition(s, body, { evenInSafeZone: true });
    if (!hasAlert(s.id, "panic")) await fireAlert(sessionById(s.id)!, "panic");
    return panicReply(sessionById(s.id)!);
  });

  // Alert timeline for the phone ("Stay with me"). Duress looks exactly like a cancel (rule 7).
  app.get<{ Params: { id: string } }>("/sessions/:id/status", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const s = ownSession(req, reply, user);
    if (!s) return;
    return sessionStatus(s);
  });
}
