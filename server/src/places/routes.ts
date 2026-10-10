import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { log } from "../log.js";
import { authUser } from "../routes/common.js";
import { findNearby } from "./nearby.js";

const query = z.object({
  type: z.enum(["police", "hospital"]),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  limit: z.coerce.number().int().min(1).max(10).default(5),
});

// GET /places/nearby: Google Places only (rule 3). The phone shows "Source: Google Maps".
export async function placesRoutes(app: FastifyInstance) {
  app.get("/places/nearby", async (req, reply) => {
    if (!authUser(req, reply)) return;
    const q = query.parse(req.query);
    try {
      return { type: q.type, source: "Google Maps", places: await findNearby(q.type, q.lat, q.lng, q.limit) };
    } catch (err) {
      log.error(`places failed: ${(err as Error).message}`);
      return reply.code(502).send({ error: "Google Places unavailable" });
    }
  });
}
