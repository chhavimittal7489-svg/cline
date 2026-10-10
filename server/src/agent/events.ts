import { db, run } from "../db.js";
import { log } from "../log.js";

// Visible trail of what the escalation agent did. Shown on the phone timeline and the
// guardian page, and printed in the server log for the demo.
db.exec(`
CREATE TABLE IF NOT EXISTS agent_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL
);`);

export function addAgentEvent(sessionId: string, text: string, kind: "agent" | "info" = "agent") {
  run("INSERT INTO agent_events (session_id, at, kind, text) VALUES (?, ?, ?, ?)", sessionId, Date.now(), kind, text);
  log.info(`[agent] ${text}`);
}
