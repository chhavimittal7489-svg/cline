import Fastify from "fastify";
import cors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { z } from "zod";
import { setLogger } from "./log.js";
import { userRoutes } from "./routes/users.js";
import { sessionRoutes } from "./routes/sessions.js";
import { panicRoutes } from "./routes/panic.js";
import { helpRoutes } from "./routes/help.js";
import { guardianRoutes } from "./routes/guardian.js";
import { placesRoutes } from "./places/routes.js";
import { buddyRoutes } from "./buddy/routes.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

export async function buildApp() {
  const app = Fastify({ logger: { level: "info" } });
  setLogger(app.log);
  await app.register(cors, { origin: true });
  await app.register(fastifyStatic, { root: publicDir });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: "invalid request", issues: err.issues });
    // Client errors raised by Fastify or plugins (bad JSON, upload too large, ...).
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) return reply.code(status).send({ error: (err as Error).message });
    app.log.error(err);
    return reply.code(500).send({ error: "server error" });
  });

  app.get("/health", async () => ({ ok: true, time: new Date().toISOString() }));
  await app.register(userRoutes);
  await app.register(sessionRoutes);
  // Every lane's plugin is registered here once, so no lane needs to edit this file (docs/LANES.md).
  await app.register(panicRoutes); // lane 1
  await app.register(helpRoutes); // lane 1
  await app.register(guardianRoutes); // lane 2
  await app.register(placesRoutes); // lane 2
  await app.register(buddyRoutes); // lane 2

  return app;
}
