import { randomInt } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { run } from "../db.js";
import { log } from "../log.js";
import { authUser } from "../routes/common.js";
import { buddyOf, domain } from "./common.js";
import { walkRoutes } from "./walks.js";

// Walking buddy (docs/API.md). Verified institute email required. Allowed shortcut (BRIEF):
// the one-time code is printed in the server log.
const emailBody = z.object({ email: z.string().trim().toLowerCase().email().max(120) });
const verifyBody = emailBody.extend({ code: z.string().trim().length(6) });

export async function buddyRoutes(app: FastifyInstance) {
  await app.register(walkRoutes);

  app.post("/buddy/email/start", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const { email } = emailBody.parse(req.body);
    if (email.split("@")[1] !== domain()) return reply.code(403).send({ error: `Use your @${domain()} email` });
    const code = String(randomInt(100000, 1000000));
    const expires = Date.now() + 10 * 60_000;
    run(`INSERT INTO buddy_profiles (user_id, email, verified, code, code_expires, tries) VALUES (?, ?, 0, ?, ?, 0)
         ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, code = excluded.code, code_expires = excluded.code_expires, tries = 0`,
      user.id, email, code, expires);
    log.info(`buddy code for ${email}: ${code}`);
    return { ok: true, expiresAt: expires };
  });

  app.post("/buddy/email/verify", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const { email, code } = verifyBody.parse(req.body);
    const b = buddyOf(user.id);
    const ok = b && b.email === email && b.code === code && (b.code_expires ?? 0) > Date.now() && b.tries < 5;
    if (!ok) {
      if (b) run("UPDATE buddy_profiles SET tries = tries + 1 WHERE user_id = ?", user.id);
      return reply.code(400).send({ error: "Code is wrong or expired" });
    }
    run("UPDATE buddy_profiles SET verified = 1, code = NULL WHERE user_id = ?", user.id);
    return { ok: true, verified: true, email };
  });

  app.get("/buddy/me", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const b = buddyOf(user.id);
    return { verified: !!b?.verified, email: b?.verified ? b.email : null, photoUrl: null };
  });
}
