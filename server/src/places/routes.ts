import type { FastifyInstance } from "fastify";

// Lane 2: GET /places/nearby (Google Places). Also export findNearby() from ./nearby.ts
// for the agent. Contract: docs/API.md "Nearby help". Already registered in app.ts.
export async function placesRoutes(_app: FastifyInstance) {}
