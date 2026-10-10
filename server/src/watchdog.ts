import { config } from "./config.js";
import { getAll, run, type SessionRow } from "./db.js";
import { fireAlert } from "./alerts.js";
import { log } from "./log.js";

const TICK_MS = 5000;

// Runs every 5 s on the server, so alerts go out even if the phone is dead.
export async function checkSessions(now = Date.now()): Promise<void> {
  const sessions = getAll<SessionRow>("SELECT * FROM sessions WHERE status IN ('active', 'duress')");
  for (const s of sessions) {
    // Suspicion mode turns itself off after 30 min unless extended. Silent: nothing happened.
    // (Keyword/panic/duress clear expires_at, so an emergency is never ended this way.)
    if (s.status === "active" && s.kind === "suspicion" && s.expires_at != null && now >= s.expires_at) {
      run("UPDATE sessions SET status = 'ended', ended_at = ? WHERE id = ?", now, s.id);
      continue;
    }
    // Check-in timer ran out (duress sessions have already alerted).
    if (s.status === "active" && s.timer_ends_at != null && !s.timer_alerted && now >= s.timer_ends_at) {
      run("UPDATE sessions SET timer_alerted = 1 WHERE id = ?", s.id);
      await fireAlert(s, "timer");
    }
    // Dead man's switch. Off inside a safe zone (safety rule 6) and for medical sessions,
    // where she has already called for help and the phone may be put down.
    const silentMs = now - s.last_heartbeat_at;
    if (s.kind !== "medical" && !s.in_safe_zone && !s.lost_contact && silentMs > config.heartbeatTimeoutSeconds * 1000) {
      run("UPDATE sessions SET lost_contact = 1 WHERE id = ?", s.id);
      await fireAlert(s, "lost_contact");
    }
  }
}

export function startWatchdog(): NodeJS.Timeout {
  let running = false;
  return setInterval(async () => {
    if (running) return; // never overlap ticks, so an alert can't be sent twice
    running = true;
    try {
      await checkSessions();
    } catch (err) {
      log.error(`watchdog error: ${(err as Error).message}`);
    } finally {
      running = false;
    }
  }, TICK_MS);
}
