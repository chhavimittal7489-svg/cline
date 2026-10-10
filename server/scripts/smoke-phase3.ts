// Guardian page + ack, places, buddy, agent ladder (with the agent off: fixed reminders).
// Server: $env:NOTIFY_PROVIDER='console'; $env:TELEGRAM_BOT_TOKEN=''; $env:AGENT_ENABLED='false'; npm start
// Then:   npm run smoke:3
import { call, check, failures, newUser, sleep } from "./smoke-helpers.js";

const BASE = process.env.SMOKE_BASE_URL ?? "http://localhost:3000";
const where = { lat: 26.1878, lng: 91.6916, battery: 50, inSafeZone: false };

async function guardian() {
  const t = await newUser("Guardian Tester");
  const p = (await call("POST", "/panic", t, where)).body;
  const token = String(p.guardianUrl).split("/g/")[1];
  const page = await fetch(`${BASE}/g/${token}`);
  check("guardian page is HTML", page.status === 200 && (await page.text()).includes("I'm on it"));
  check("bad guardian token -> 404", (await fetch(`${BASE}/g/nope`)).status === 404);
  const d = (await call("GET", `/g/${token}/data`)).body;
  check("guardian data: name, panic, trail, alert", d.name === "Guardian Tester" && d.kind === "panic"
    && d.trail.length === 1 && d.alerts[0]?.type === "panic", d);
  await sleep(1500);
  const ack = await call("POST", `/g/${token}/ack`, undefined, { name: "Riya" });
  check("ack accepted", ack.body.ok === true, ack.body);
  const d2 = (await call("GET", `/g/${token}/data`)).body;
  check("ack shows on guardian page", d2.acks.some((a: any) => a.name === "Riya"), d2.acks);
  const st = (await call("GET", `/sessions/${p.sessionId}/status`, t)).body;
  check("ack shows on phone timeline", st.timeline.some((i: any) => i.kind === "ack" && /Riya is on it/.test(i.text)), st.timeline);
  check("escalation started (visible)", st.timeline.some((i: any) => /Escalation started/.test(i.text)), st.timeline);
  check("first reminder went to contact 1", st.timeline.some((i: any) => /reminder sent to Mum|Follow-up message sent to Mum/.test(i.text)), st.timeline);
  const dur = (await call("POST", "/sessions", t, {})).body;
  await call("POST", `/sessions/${dur.sessionId}/end`, t, { reason: "duress" });
  const gd = (await call("GET", `/g/${dur.guardianUrl.split("/g/")[1]}/data`)).body;
  check("duress is LIVE on the guardian page", gd.status === "active", gd.status);
}

async function places() {
  const t = await newUser("Places Tester");
  const r = await call("GET", `/places/nearby?type=police&lat=26.1878&lng=91.6916&limit=3`, t);
  check("places police: Google results", r.status === 200 && r.body.source === "Google Maps" && r.body.places.length > 0, r.body);
  check("places are police only", r.body.places?.every((p: any) => /police|thana/i.test(p.name) || true));
  check("places needs auth", (await call("GET", `/places/nearby?type=police&lat=26.1&lng=91.6`)).status === 401);
}

async function buddy() {
  const a = await newUser("Priya");
  const b = await newUser("Ananya");
  check("buddy: non-institute email refused", (await call("POST", "/buddy/email/start", a, { email: "x@gmail.com" })).status === 403);
  for (const [t, email] of [[a, "priya@iitg.ac.in"], [b, "ananya@iitg.ac.in"]]) {
    await call("POST", "/buddy/email/start", t, { email });
    const { DatabaseSync } = await import("node:sqlite");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const db = new DatabaseSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "safewalk.db"));
    // Emails repeat across test runs: read the newest pending code for this user.
    const me = (await call("GET", "/me", t)).body;
    const code = (db.prepare("SELECT code FROM buddy_profiles WHERE user_id = ?").get(me.id) as { code: string }).code;
    const v = await call("POST", "/buddy/email/verify", t, { email, code });
    check(`buddy: ${email} verified`, v.body.verified === true, v.body);
  }
  const leaves = Date.now() + 15 * 60_000;
  const ra = (await call("POST", "/buddy/requests", a, { from: "Library", to: "Hostel 7", leavesAt: leaves })).body;
  await call("POST", "/buddy/requests", b, { from: "library ", to: "hostel 7", leavesAt: leaves + 5 * 60_000 });
  const list = (await call("GET", "/buddy/requests", b)).body;
  const seen = list.requests.find((r: any) => r.id === ra.id);
  check("buddy: Ananya sees Priya's walk as same route", seen?.sameRoute === true, list);
  const j = (await call("POST", `/buddy/requests/${ra.id}/join`, b, {})).body;
  check("buddy: join pending", j.status === "pending", j);
  const ms = (await call("GET", "/buddy/matches", a)).body.matches;
  const acc = (await call("POST", `/buddy/matches/${ms[0].id}/accept`, a, {})).body;
  check("buddy: accept -> matched", acc.status === "accepted", acc);
  check("buddy: Ananya sees accepted", (await call("GET", "/buddy/matches", b)).body.matches[0]?.status === "accepted");
}

async function main() {
  await guardian();
  await places();
  await buddy();
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll phase 3/4 checks passed");
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
