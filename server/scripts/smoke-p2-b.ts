// Smoke tests part B: panic, audio chunks, status timeline, medical, battery, duress status.
import { existsSync } from "node:fs";
import path from "node:path";
import { alertCount, alertsFor, call, check, dataDir, getBytes, heartbeat, newUser, uploadChunk } from "./smoke-helpers.js";
import { where, zone } from "./smoke-p2-a.js";

export async function panicAndAudio() {
  const t = await newUser("Panic Tester");
  const p = (await call("POST", "/panic", t, { ...where, ...zone })).body;
  check("panic without session creates one", p.kind === "panic" && String(p.guardianUrl).includes("/g/"), p);
  check("panic alert sent instantly, inside safe zone", alertCount(p.sessionId, "panic") === 1);
  const w = (await call("POST", "/sessions", t, { destination: "Hostel 7" })).body;
  const up = (await call("POST", "/panic", t, { sessionId: w.sessionId })).body;
  check("panic upgrades open walk (same id + link)", up.sessionId === w.sessionId && up.guardianUrl === w.guardianUrl, up);

  const bytes = new TextEncoder().encode("fake-m4a-chunk-0");
  const a0 = await uploadChunk(t, p.sessionId, 0, bytes);
  check("audio chunk 0 accepted", a0.status === 200 && a0.body.duplicate === false, a0.body);
  const again = await uploadChunk(t, p.sessionId, 0, new TextEncoder().encode("different"));
  check("same seq again -> duplicate, 200", again.status === 200 && again.body.duplicate === true, again.body);
  check("chunk 1 accepted", (await uploadChunk(t, p.sessionId, 1, bytes)).body.duplicate === false);
  check("audio file saved under data/audio", existsSync(path.join(dataDir, "audio", p.sessionId, "00000.m4a")));
  const token = String(p.guardianUrl).split("/g/")[1];
  const g = await getBytes(`/g/${token}/audio/0`);
  check("guardian audio returns first file", g.status === 200 && new TextDecoder().decode(g.bytes) === "fake-m4a-chunk-0", g);
  check("guardian audio unknown seq -> 404", (await getBytes(`/g/${token}/audio/9`)).status === 404);
  check("missing file -> 400", (await uploadChunk(t, p.sessionId, 2, bytes, { withFile: false })).status === 400);
  const walk = (await call("POST", "/sessions", t, {})).body;
  check("audio on a walk -> 409", (await uploadChunk(t, walk.sessionId, 0, bytes)).status === 409);
  const st = (await call("GET", `/sessions/${p.sessionId}/status`, t)).body;
  check("status: chunksReceived 2", st.chunksReceived === 2, st);
  check("status timeline: panic alert sent to Mum and Riya",
    st.timeline.some((i: any) => i.kind === "alert" && /Mum and Riya: panic button pressed/.test(i.text)), st.timeline);
}

export async function medical() {
  const t = await newUser("Medical Tester");
  await call("PATCH", "/me", t, { medicalCard: { bloodGroup: "O-", conditions: "Asthma" } });
  const m = await call("POST", "/medical", t, { ...where, ...zone, address: "Hostel 7, IIT Guwahati", state: "Assam" });
  check("medical returns 108 for Assam", m.body.ambulance?.number === "108" && m.body.address === "Hostel 7, IIT Guwahati", m.body);
  const msg = alertsFor(m.body.sessionId).find((a) => a.type === "medical")?.message ?? "";
  check("medical alert: address, 108, card, location", /Address: Hostel 7.*108.*blood group O-.*maps\.google/.test(msg), msg);
  const other = (await call("POST", "/medical", t, { state: "Kerala" })).body;
  check("medical elsewhere -> 112", other.ambulance?.number === "112", other);
  check("medical with no body still works", (await call("POST", "/medical", t, {})).body.ambulance?.number === "112");
}

export async function batteryLow() {
  const t = await newUser("Battery Tester");
  const s = (await call("POST", "/sessions", t, {})).body;
  await heartbeat(t, s.sessionId, { battery: 40 });
  check("no battery alert at 40%", alertCount(s.sessionId, "battery_low") === 0);
  await heartbeat(t, s.sessionId, { battery: 9 });
  await heartbeat(t, s.sessionId, { battery: 8 });
  check("battery_low alert exactly once", alertCount(s.sessionId, "battery_low") === 1);
  const z = (await call("POST", "/sessions", t, {})).body;
  await heartbeat(t, z.sessionId, { battery: 5, inSafeZone: true });
  check("no battery alert inside safe zone", alertCount(z.sessionId, "battery_low") === 0);
}

export async function duressStatus() {
  const t = await newUser("Duress Status Tester");
  const s = (await call("POST", "/sessions", t, {})).body;
  await call("POST", `/sessions/${s.sessionId}/end`, t, { reason: "duress" });
  const c = (await call("POST", "/sessions", t, {})).body;
  await call("POST", `/sessions/${c.sessionId}/end`, t, { reason: "cancel" });
  const d = (await call("GET", `/sessions/${s.sessionId}/status`, t)).body;
  const n = (await call("GET", `/sessions/${c.sessionId}/status`, t)).body;
  check("duress status looks like cancel", d.status === "ended" && d.timeline.length === 0 && n.status === "ended", { d, n });
  const keys = (o: object) => Object.keys(o).sort().join();
  check("duress status has same shape as cancel", keys(d) === keys(n));
}
