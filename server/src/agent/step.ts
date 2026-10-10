import { Agent } from "@cline/sdk";
import { config } from "../config.js";
import type { ContactRow, UserRow } from "../db.js";
import { formatTime, type AlertType } from "../alerts.js";
import { log } from "../log.js";
import { buildTools } from "./tools.js";

const STEP_TIMEOUT_MS = 60_000;

const SYSTEM = `You are the SafeWalk escalation assistant. A woman's safety alert has ALREADY been sent to her contacts by a fixed template. Your job is one follow-up step: write ONE short, calm, factual message to ONE contact and send it with send_notification.
Rules you must never break:
- Never say or suggest she is probably fine, and never suggest cancelling or ignoring the alert.
- Never invent phone numbers, names or places. Only use numbers/places returned by find_nearby or get_helplines.
- Plain language, at most 5 short sentences, no emojis. Always include the live link.
- Ask the contact to open the live link and press "I'm on it", or to call her.
Steps: call get_session_context; call find_nearby (type police, or hospital for a medical alert); call get_transcripts if this is a panic/keyword alert; then send_notification exactly once to the given contactId; then call finish.`;

// One AI-written follow-up (Cline SDK agent, billed to Cline credits).
export async function runAgentStep(sessionId: string, user: UserRow, contact: ContactRow, i: number, total: number, type: AlertType) {
  const agent = new Agent({
    providerId: config.agentProvider,
    modelId: config.agentModel,
    apiKey: config.clineApiKey,
    systemPrompt: SYSTEM,
    tools: buildTools(sessionId, [contact.id]),
    maxIterations: 8,
  });
  const escalation = i > 0
    ? "Earlier contacts have not pressed \"I'm on it\", so say clearly that this is an escalation."
    : "This is the first follow-up after the alert.";
  const prompt = `Alert type: ${type}. Her name: ${user.name}. Contact to message now: ${contact.name} (contactId "${contact.id}"), contact ${i + 1} of ${total}. ${escalation} Current local time (India, IST): ${formatTime(Date.now())}. Write times only in IST like "9:42 pm", never UTC.`;
  const timer = setTimeout(() => agent.abort("timeout"), STEP_TIMEOUT_MS);
  try {
    const result = await agent.run(prompt);
    log.info(`[agent] step for ${contact.name}: ${result.status}, ${result.iterations} iterations${result.error ? `, error ${result.error.message}` : ""}`);
  } finally {
    clearTimeout(timer);
  }
}
