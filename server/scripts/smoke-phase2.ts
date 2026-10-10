// Lane 1 no-AI endpoints: medical card, session kinds, keyword, panic, audio, medical,
// battery_low, helplines, status timeline. Same server setup as smoke-phase1 (console notifier):
//   $env:NOTIFY_PROVIDER='console'; $env:TELEGRAM_BOT_TOKEN=''; npm start
// then: npm run smoke:2   (about 10 s)
import { call, check, failures } from "./smoke-helpers.js";
import { keywordInSafeZone, medicalCardAndHelplines, suspicionMode } from "./smoke-p2-a.js";
import { batteryLow, duressStatus, medical, panicAndAudio } from "./smoke-p2-b.js";

async function main() {
  check("health", (await call("GET", "/health")).body.ok === true);
  await medicalCardAndHelplines();
  await keywordInSafeZone();
  await panicAndAudio();
  await medical();
  await batteryLow();
  await duressStatus();
  await suspicionMode();
  console.log(failures ? `\n${failures} check(s) FAILED` : "\nAll lane 1 no-AI checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
