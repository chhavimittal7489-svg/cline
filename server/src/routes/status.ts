import { getAll, getOne, type AlertRow, type SessionRow } from "../db.js";
import "../agent/events.js"; // creates the agent_events table

interface TimelineItem {
  at: number;
  kind: "alert" | "agent" | "ack" | "info";
  text: string;
}

const REASON: Record<string, (s: SessionRow) => string> = {
  timer: () => "walk timer ran out",
  lost_contact: () => "lost contact with your phone",
  keyword: (s) => `keyword "${s.keyword ?? "help"}" heard`,
  panic: () => "panic button pressed",
  medical: () => "medical help requested",
  battery_low: () => "battery low",
};

const names = (json: string | null): string[] => (json ? (JSON.parse(json) as string[]) : []);
const joinNames = (list: string[]) =>
  list.length <= 1 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;

function alertItems(a: AlertRow, s: SessionRow): TimelineItem[] {
  const reason = (REASON[a.type] ?? (() => a.type))(s);
  if (a.sent_to == null) return [{ at: a.created_at, kind: "alert", text: `Sending alert: ${reason}` }];
  const sent = names(a.sent_to);
  const failed = names(a.failed_to);
  const items: TimelineItem[] = [];
  if (sent.length) items.push({ at: a.created_at, kind: "alert", text: `Alert sent to ${joinNames(sent)}: ${reason}` });
  if (failed.length) {
    items.push({ at: a.created_at, kind: "info", text: `Could not reach ${joinNames(failed)} (Telegram link not opened yet?)` });
  }
  if (!sent.length && !failed.length) items.push({ at: a.created_at, kind: "info", text: `No contacts set up to alert: ${reason}` });
  return items;
}

// GET /sessions/:id/status. Safety rule 7: a duress session must look exactly like a session
// cancelled at that moment, so nothing from the duress alert onwards is ever shown.
export function sessionStatus(s: SessionRow) {
  const duressAt = s.status === "duress"
    ? getOne<{ at: number }>("SELECT MIN(created_at) AS at FROM alerts WHERE session_id = ? AND type = 'duress'", s.id)?.at ?? 0
    : Infinity;
  const alerts = getAll<AlertRow>("SELECT * FROM alerts WHERE session_id = ? AND type != 'duress' ORDER BY created_at", s.id);
  const acks = getAll<{ name: string; at: number }>("SELECT name, at FROM acks WHERE session_id = ? ORDER BY at", s.id);
  const events = getAll<{ at: number; kind: "agent" | "info"; text: string }>(
    "SELECT at, kind, text FROM agent_events WHERE session_id = ? ORDER BY at", s.id,
  );
  const timeline = [
    ...alerts.flatMap((a) => alertItems(a, s)),
    // Acks are shown from the acks table below, so skip their duplicate agent event.
    ...events.filter((e) => !e.text.endsWith("Escalation stopped.")).map((e): TimelineItem => ({ at: e.at, kind: e.kind, text: e.text })),
    ...acks.map((k): TimelineItem => ({ at: k.at, kind: "ack", text: `${k.name} is on it` })),
  ]
    .filter((i) => i.at < duressAt)
    .sort((a, b) => a.at - b.at);
  const chunks = s.status === "duress"
    ? 0
    : getOne<{ n: number }>("SELECT COUNT(*) AS n FROM audio_chunks WHERE session_id = ?", s.id)!.n;
  return {
    sessionId: s.id,
    kind: s.kind,
    status: s.status === "active" ? "active" : "ended",
    startedAt: s.created_at,
    timerEndsAt: s.timer_ends_at,
    expiresAt: s.expires_at,
    inSafeZone: !!s.in_safe_zone,
    lastHeartbeatAt: s.last_heartbeat_at,
    chunksReceived: chunks,
    timeline,
  };
}
