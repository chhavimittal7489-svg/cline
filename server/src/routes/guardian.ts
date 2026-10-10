import type { FastifyInstance } from "fastify";

// Lane 2: guardian page routes (GET /g/:token, GET /g/:token/data, POST /g/:token/ack).
// Contract: docs/API.md "Guardian page". Already registered in app.ts; add routes here.
export async function guardianRoutes(_app: FastifyInstance) {}
