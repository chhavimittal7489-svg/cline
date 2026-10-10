import { Agent } from "@cline/sdk";
import { config } from "../config.js";
import { getOne, type AudioChunkRow } from "../db.js";
import { log } from "../log.js";
import { transcribeChunk } from "../transcribe.js";
import { agentEnabled } from "./escalation.js";
import { buildTools } from "./tools.js";

// After each audio chunk: transcribe it (Groq), then refresh the AI summary at most every 30 s.
// The summary is shown labelled "AI summary — may contain errors" with the audio link (rule 4).
const lastSummary = new Map<string, number>();
const SUMMARY_EVERY_MS = 30_000;

export function onAudioChunk(sessionId: string, seq: number) {
  void (async () => {
    const chunk = getOne<AudioChunkRow>("SELECT * FROM audio_chunks WHERE session_id = ? AND seq = ?", sessionId, seq);
    if (!chunk) return;
    const text = await transcribeChunk(chunk);
    if (!text || text === "(no speech)" || !agentEnabled()) return;
    if (Date.now() - (lastSummary.get(sessionId) ?? 0) < SUMMARY_EVERY_MS) return;
    lastSummary.set(sessionId, Date.now());
    await summarise(sessionId);
  })().catch((err) => log.warn(`audio follow-up failed: ${(err as Error).message}`));
}

async function summarise(sessionId: string) {
  const agent = new Agent({
    providerId: config.agentProvider,
    modelId: config.agentModel,
    apiKey: config.clineApiKey,
    systemPrompt: `You summarise emergency audio transcripts for a family member. Call get_transcripts, then save_summary with 1-3 short factual sentences about what can be heard (who/what/where if stated). Transcripts may be wrong: say "seems" where unsure. Never say she is safe or that the alert can be ignored. Never invent names, places or numbers. Then call finish.`,
    tools: buildTools(sessionId, []),
    maxIterations: 5,
  });
  const timer = setTimeout(() => agent.abort("timeout"), 45_000);
  try {
    await agent.run("Summarise the transcripts for this emergency now.");
  } finally {
    clearTimeout(timer);
  }
}
