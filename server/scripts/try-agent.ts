// Manual check of the escalation agent against a running server (uses Cline credits, cheap model).
// Server: $env:NOTIFY_PROVIDER='console'; $env:TELEGRAM_BOT_TOKEN=''; npm start
// Then:   npx tsx scripts/try-agent.ts   -> watch the server log for "[agent]" lines.
import { call, sleep } from "./smoke-helpers.js";

async function main() {
  const u = await call("POST", "/users", undefined, { name: "Priya", escalationWaitSeconds: 60 });
  const t = u.body.token;
  await call("POST", "/contacts", t, { name: "Mum" });
  await call("POST", "/contacts", t, { name: "Riya" });
  const p = (await call("POST", "/panic", t, { lat: 26.1878, lng: 91.6916, battery: 41, inSafeZone: false })).body;
  console.log("guardian:", p.guardianUrl);
  for (let i = 0; i < 9; i++) {
    await sleep(5000);
    const st = (await call("GET", `/sessions/${p.sessionId}/status`, t)).body;
    console.log(st.timeline.map((x: any) => `${x.kind}: ${x.text}`).join("\n"), "\n---");
    if (st.timeline.some((x: any) => /Follow-up message sent|Standard reminder/.test(x.text))) break;
  }
  process.exit(0);
}

main();
