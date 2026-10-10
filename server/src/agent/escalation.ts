import { config } from "../config.js";
import { getAll, getOne, type ContactRow, type SessionRow, type UserRow } from "../db.js";
import { log } from "../log.js";
import { notify } from "../notify/index.js";
import { guardianUrl, type AlertType } from "../alerts.js";
import { addAgentEvent } from "./events.js";
import { runAgentStep } from "./step.js";

// Escalation after a template alert. The LADDER is plain code (who, when, stop on ack), so it
// keeps going even if the AI fails. The AI agent (Cline SDK) only writes each follow-up message
// from real data via its tools. Nothing here can cancel or lower an alert (rule 2).
const running = new Set<string>();

export const agentEnabled = () => process.env.AGENT_ENABLED !== "false" && !!config.clineApiKey;

const sessionOf = (id: string) => getOne<SessionRow>("SELECT * FROM sessions WHERE id = ?", id);
const acked = (id: string) => !!getOne("SELECT 1 FROM acks WHERE session_id = ? LIMIT 1", id);
// Only her real PIN ends a session (status 'ended'). Duress sessions keep escalating.
const stopped = (id: string) => acked(id) || sessionOf(id)?.status === "ended";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForAck(sessionId: string, seconds: number) {
  const until = Date.now() + seconds * 1000;
  while (Date.now() < until && !stopped(sessionId)) await sleep(2000);
}

export function startEscalation(sessionId: string, type: AlertType) {
  if (type === "battery_low" || running.has(sessionId)) return;
  running.add(sessionId);
  void ladder(sessionId, type)
    .catch((err) => log.error(`escalation failed for ${sessionId}: ${(err as Error).message}`))
    .finally(() => running.delete(sessionId));
}

async function ladder(sessionId: string, type: AlertType) {
  const s = sessionOf(sessionId)!;
  const user = getOne<UserRow>("SELECT * FROM users WHERE id = ?", s.user_id)!;
  const contacts = getAll<ContactRow>("SELECT * FROM contacts WHERE user_id = ? AND tier = 'inner' ORDER BY position", s.user_id);
  if (!contacts.length) return;
  const wait = user.escalation_wait_seconds;
  const mins = Math.max(1, Math.round(wait / 60));
  addAgentEvent(sessionId, `Escalation started: asking ${contacts.map((c) => c.name).join(", then ")} in turn, ${mins} min apart, until someone presses "I'm on it"`, "info");
  for (let i = 0; i < contacts.length; i++) {
    if (stopped(sessionId)) return;
    await followUp(sessionId, user, contacts[i], i, contacts.length, type);
    await waitForAck(sessionId, wait);
  }
  if (stopped(sessionId)) return;
  // Nobody confirmed: plain-code final message pointing to the official emergency number.
  const text = `SafeWalk: nobody has confirmed they are helping ${user.name} yet. Please call 112 (national emergency number) and share her live link: ${guardianUrl(s)}`;
  await Promise.all(contacts.map((c) => notify({ name: c.name, telegramChatId: c.telegram_chat_id }, text)));
  addAgentEvent(sessionId, "No one confirmed. Asked everyone in the inner circle to call 112", "info");
}

const sentCount = (sessionId: string, name: string) =>
  getOne<{ n: number }>(
    "SELECT COUNT(*) AS n FROM agent_events WHERE session_id = ? AND (text = ? OR text = ?)",
    sessionId, `Follow-up message sent to ${name}`, `Could not reach ${name}`,
  )!.n;

async function followUp(sessionId: string, user: UserRow, contact: ContactRow, i: number, total: number, type: AlertType) {
  const before = sentCount(sessionId, contact.name);
  if (agentEnabled()) {
    try {
      addAgentEvent(sessionId, `Writing follow-up for ${contact.name} (contact ${i + 1} of ${total})`);
      await runAgentStep(sessionId, user, contact, i, total, type);
    } catch (err) {
      log.warn(`agent step failed: ${(err as Error).message}`);
    }
  }
  if (stopped(sessionId) || sentCount(sessionId, contact.name) > before) return;
  // AI unavailable or did not send: a fixed reminder still goes out.
  const s = sessionOf(sessionId)!;
  const text = `SafeWalk reminder: ${user.name} may still need help and nobody has confirmed yet. Please open her live link and press "I'm on it": ${guardianUrl(s)}`;
  const ok = await notify({ name: contact.name, telegramChatId: contact.telegram_chat_id }, text);
  addAgentEvent(sessionId, ok ? `Standard reminder sent to ${contact.name}` : `Could not reach ${contact.name}`, "info");
}
