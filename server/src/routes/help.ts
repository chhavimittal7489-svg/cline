import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { fireAlert, guardianUrl } from "../alerts.js";
import { medicalCardOf } from "../db.js";
import { allHelplines, ambulanceFor, helplineJson, helplinesFor, type Helpline } from "../helplines.js";
import { log } from "../log.js";
import { hasAlert, openOrUpgrade, positionFields, recordPosition, sessionById } from "../sessionStore.js";
import { authUser } from "./common.js";

// Lane 1: GET /helplines and POST /medical (medical fast-dial).
// Contract: docs/API.md "Medical and helplines".

const helplinesQuery = z.object({ state: z.string().trim().max(60).optional() });
const medicalBody = z.object({
  sessionId: z.string().max(64).optional(),
  address: z.string().trim().max(300).optional(),
  state: z.string().trim().max(60).optional(),
  ...positionFields,
});

// A broken helplines.json must never block a medical alert; the phone dials its cached number or 112.
function safeHelplines(): Helpline[] {
  try {
    return allHelplines();
  } catch (err) {
    log.error(`data/helplines.json could not be read: ${(err as Error).message}`);
    return [];
  }
}

export async function helpRoutes(app: FastifyInstance) {
  // No auth: the phone fetches and caches this for offline use.
  app.get("/helplines", async (req) => {
    const { state } = helplinesQuery.parse(req.query ?? {});
    const list = safeHelplines();
    const ambulance = ambulanceFor(state, list);
    return {
      state: state ?? null,
      ambulance: ambulance ? helplineJson(ambulance) : null,
      helplines: helplinesFor(state, list).map(helplineJson),
    };
  });

  // Medical fast-dial. The phone dials first and calls this in parallel. Always works,
  // also inside a safe zone (rule 6). The number comes only from helplines.json (rule 3).
  app.post("/medical", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const body = medicalBody.parse(req.body ?? {});
    const ambulance = ambulanceFor(body.state, safeHelplines());
    const s = openOrUpgrade(user, body.sessionId, "medical", body);
    recordPosition(s, body, { evenInSafeZone: true });
    if (!hasAlert(s.id, "medical")) {
      await fireAlert(sessionById(s.id)!, "medical", { address: body.address, ambulance, medicalCard: medicalCardOf(user) });
    }
    return {
      ok: true,
      sessionId: s.id,
      guardianUrl: guardianUrl(s),
      ambulance: ambulance ? { number: ambulance.number, purpose: ambulance.purpose, sourceUrl: ambulance.sourceUrl } : null,
      address: body.address ?? null,
    };
  });
}
