// Smoke tests part A: medical card, helplines, suspicion mode, keyword. Run via smoke-phase2.ts.
import {
  alertCount, alertsFor, call, check, heartbeat, locationCount, newUser, sessionRow, setSessionField, sleep,
} from "./smoke-helpers.js";

export const zone = { inSafeZone: true };
export const where = { lat: 26.1878, lng: 91.6916, accuracy: 10, battery: 54 };

export async function medicalCardAndHelplines() {
  const t = await newUser("Card Tester");
  check("medicalCard null by default", (await call("GET", "/me", t)).body.medicalCard === null);
  const card = { bloodGroup: "B+", allergies: "Penicillin", homeAddress: "Hostel 7, IIT Guwahati" };
  const p = await call("PATCH", "/me", t, { medicalCard: card });
  check("PATCH /me saves medical card", p.body.medicalCard?.bloodGroup === "B+", p.body);
  check("GET /me returns medical card", (await call("GET", "/me", t)).body.medicalCard?.allergies === "Penicillin");
  check("PATCH medicalCard null clears it", (await call("PATCH", "/me", t, { medicalCard: null })).body.medicalCard === null);

  const assam = (await call("GET", "/helplines?state=assam")).body;
  const nums = assam.helplines.map((h: any) => h.number);
  check("helplines Assam: national + 108 + 181", nums.includes("112") && nums.includes("108") && nums.includes("181"), nums);
  check("helplines Assam ambulance 108", assam.ambulance?.number === "108", assam.ambulance);
  check("every helpline has sourceUrl", assam.helplines.every((h: any) => /^https?:\/\//.test(h.sourceUrl)));
  const kerala = (await call("GET", "/helplines?state=Kerala")).body;
  check("other state: national only, ambulance 112",
    kerala.ambulance?.number === "112" && !kerala.helplines.some((h: any) => h.coverage !== "National"), kerala);
  check("helplines needs no auth", (await call("GET", "/helplines")).status === 200);
}

export async function suspicionMode() {
  const t = await newUser("Uneasy Tester");
  const s = (await call("POST", "/sessions", t, { kind: "suspicion", inSafeZone: false })).body;
  const in30 = Date.now() + 30 * 60_000;
  check("suspicion session expires in ~30 min", s.kind === "suspicion" && Math.abs(s.expiresAt - in30) < 10_000, s);
  const ext = (await call("POST", `/sessions/${s.sessionId}/extend`, t, { minutes: 15 })).body;
  check("extend adds 15 min", ext.expiresAt - s.expiresAt >= 15 * 60_000 - 1000, ext);
  const walk = (await call("POST", "/sessions", t, { destination: "Library" })).body;
  check("walk kind default, no expiry", walk.kind === "walk" && walk.expiresAt === null, walk);
  check("extend on a walk -> 409", (await call("POST", `/sessions/${walk.sessionId}/extend`, t, {})).status === 409);

  const s2 = (await call("POST", "/sessions", t, { kind: "suspicion" })).body;
  setSessionField(s2.sessionId, "expires_at", Date.now() - 1000);
  await sleep(6000); // one watchdog tick
  check("suspicion auto-off after expiry, silently",
    sessionRow(s2.sessionId).status === "ended" && alertsFor(s2.sessionId).length === 0, sessionRow(s2.sessionId));
  check("heartbeat after auto-off -> active false", (await heartbeat(t, s2.sessionId)).body.active === false);
}

export async function keywordInSafeZone() {
  const t = await newUser("Keyword Tester");
  const s = (await call("POST", "/sessions", t, { kind: "suspicion", ...zone })).body;
  const snippets = [{ text: "chhodo mujhe bachao", at: Date.now() }];
  const k = await call("POST", `/sessions/${s.sessionId}/keyword`, t, { keyword: "bachao", snippets, ...where, ...zone });
  check("keyword -> same session becomes panic", k.body.sessionId === s.sessionId && k.body.kind === "panic", k.body);
  check("keyword reply has chunk/heartbeat seconds", k.body.chunkSeconds === 10 && k.body.heartbeatSeconds === 5, k.body);
  const msg = alertsFor(s.sessionId).find((a) => a.type === "keyword")?.message ?? "";
  check("keyword alert sent instantly, inside safe zone", /heard the word "bachao".*Live link/.test(msg), msg);
  const row = sessionRow(s.sessionId);
  check("keyword + snippets stored", row.keyword === "bachao" && JSON.parse(row.snippets)[0].text === "chhodo mujhe bachao", row);
  check("keyword location stored even in safe zone", locationCount(s.sessionId) === 1);
  check("suspicion expiry cleared on keyword", row.expires_at === null);
  await call("POST", `/sessions/${s.sessionId}/keyword`, t, { keyword: "help", ...zone });
  check("second keyword: still one keyword alert", alertCount(s.sessionId, "keyword") === 1);
  await heartbeat(t, s.sessionId, zone);
  check("panic heartbeat in safe zone stores location", locationCount(s.sessionId) === 2);
}
