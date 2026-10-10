import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { formatTime } from "../alerts.js";
import { getAll, getOne, run } from "../db.js";
import { log } from "../log.js";
import { authUser } from "../routes/common.js";
import { domain, nameOf, norm, tellInnerCircle, verified, type MatchRow, type RequestRow } from "./common.js";

const requestBody = z.object({
  from: z.string().trim().min(1).max(60),
  to: z.string().trim().min(1).max(60),
  leavesAt: z.number().int(),
  note: z.string().trim().max(140).optional(),
});

type IdReq = FastifyRequest<{ Params: { id: string } }>;

export async function walkRoutes(app: FastifyInstance) {
  app.post("/buddy/requests", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    if (!verified(user.id)) return reply.code(403).send({ error: "Verify your institute email first" });
    const b = requestBody.parse(req.body);
    const now = Date.now();
    if (b.leavesAt < now - 5 * 60_000 || b.leavesAt > now + 24 * 3600_000) {
      return reply.code(400).send({ error: "Pick a time in the next 24 hours" });
    }
    const id = randomUUID();
    run("INSERT INTO buddy_requests (id, user_id, from_place, to_place, leaves_at, note, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'open', ?)",
      id, user.id, b.from, b.to, b.leavesAt, b.note ?? null, now);
    return { id, from: b.from, to: b.to, leavesAt: b.leavesAt, note: b.note ?? null, status: "open" };
  });

  app.get("/buddy/requests", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const now = Date.now();
    const mine = getAll<RequestRow>(
      "SELECT * FROM buddy_requests WHERE user_id = ? AND status IN ('open','matched') AND leaves_at > ? ORDER BY leaves_at",
      user.id, now - 3600_000);
    const others = getAll<RequestRow>(
      `SELECT r.* FROM buddy_requests r JOIN buddy_profiles p ON p.user_id = r.user_id AND p.verified = 1
       WHERE r.user_id != ? AND r.status = 'open' AND r.leaves_at BETWEEN ? AND ? ORDER BY r.leaves_at`,
      user.id, now - 15 * 60_000, now + 3 * 3600_000);
    const same = (r: RequestRow) => mine.some((m) => m.status === "open" && norm(m.from_place) === norm(r.from_place)
      && norm(m.to_place) === norm(r.to_place) && Math.abs(m.leaves_at - r.leaves_at) <= 20 * 60_000);
    const requests = others
      .map((r) => ({ id: r.id, from: r.from_place, to: r.to_place, leavesAt: r.leaves_at, note: r.note,
        name: nameOf(r.user_id), photoUrl: null, sameRoute: same(r) }))
      .sort((a, b) => Number(b.sameRoute) - Number(a.sameRoute) || a.leavesAt - b.leavesAt);
    return { requests, mine: mine.map((m) => ({ id: m.id, from: m.from_place, to: m.to_place, leavesAt: m.leaves_at, status: m.status })) };
  });

  app.post<{ Params: { id: string } }>("/buddy/requests/:id/join", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    if (!verified(user.id)) return reply.code(403).send({ error: "Verify your institute email first" });
    const r = getOne<RequestRow>("SELECT * FROM buddy_requests WHERE id = ?", req.params.id);
    if (!r) return reply.code(404).send({ error: "walk not found" });
    if (r.user_id === user.id) return reply.code(409).send({ error: "That's your own walk" });
    const existing = getOne<MatchRow>("SELECT * FROM buddy_matches WHERE request_id = ? AND joiner_id = ?", r.id, user.id);
    if (existing) return { ok: true, matchId: existing.id, status: existing.status };
    const id = randomUUID();
    run("INSERT INTO buddy_matches (id, request_id, joiner_id, status, created_at) VALUES (?, ?, ?, 'pending', ?)", id, r.id, user.id, Date.now());
    return { ok: true, matchId: id, status: "pending" };
  });

  app.get("/buddy/matches", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const rows = getAll<RequestRow & { match_id: string; match_status: string; joiner_id: string }>(
      `SELECT m.id AS match_id, m.status AS match_status, m.joiner_id, r.* FROM buddy_matches m
       JOIN buddy_requests r ON r.id = m.request_id WHERE r.user_id = ? OR m.joiner_id = ? ORDER BY m.created_at DESC`,
      user.id, user.id);
    return {
      matches: rows.map((m) => {
        const owner = m.user_id === user.id;
        return { id: m.match_id, requestId: m.id, from: m.from_place, to: m.to_place, leavesAt: m.leaves_at,
          role: owner ? "owner" : "joiner", status: m.match_status, otherName: nameOf(owner ? m.joiner_id : m.user_id), otherPhotoUrl: null };
      }),
    };
  });

  const decide = (status: "accepted" | "declined") => async (req: IdReq, reply: FastifyReply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const m = getOne<MatchRow>("SELECT * FROM buddy_matches WHERE id = ?", req.params.id);
    const r = m && getOne<RequestRow>("SELECT * FROM buddy_requests WHERE id = ?", m.request_id);
    if (!m || !r || r.user_id !== user.id) return reply.code(404).send({ error: "match not found" });
    run("UPDATE buddy_matches SET status = ? WHERE id = ?", status, m.id);
    if (status === "accepted") {
      run("UPDATE buddy_requests SET status = 'matched' WHERE id = ?", r.id);
      const owner = nameOf(r.user_id);
      const joiner = nameOf(m.joiner_id);
      const msg = (who: string, other: string) =>
        `SafeWalk: ${who} is walking from ${r.from_place} to ${r.to_place} at ${formatTime(r.leaves_at)} with ${other} (verified @${domain()} student).`;
      await tellInnerCircle(r.user_id, msg(owner, joiner));
      await tellInnerCircle(m.joiner_id, msg(joiner, owner));
      log.info(`buddy match accepted: ${owner} + ${joiner}`);
    }
    return { ok: true, status };
  };
  app.post<{ Params: { id: string } }>("/buddy/matches/:id/accept", decide("accepted"));
  app.post<{ Params: { id: string } }>("/buddy/matches/:id/decline", decide("declined"));
}
