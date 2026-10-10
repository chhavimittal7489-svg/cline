import { readFileSync } from "node:fs";
import path from "node:path";
import { dataDir, run, type AudioChunkRow } from "./db.js";
import { log } from "./log.js";

// Speech-to-text for panic audio chunks (Groq Whisper). Behind one function so the provider
// can be swapped. Failures are logged and never block anything.
const GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions";
const MODEL = "whisper-large-v3-turbo";

export async function transcribeChunk(chunk: AudioChunkRow): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  try {
    const bytes = readFileSync(path.join(dataDir, chunk.file));
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: chunk.mime }), path.basename(chunk.file));
    form.append("model", MODEL);
    form.append("response_format", "json");
    form.append("temperature", "0");
    const res = await fetch(GROQ_URL, {
      method: "POST", headers: { authorization: `Bearer ${key}` }, body: form, signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json()) as { text?: string; error?: { message?: string } };
    if (!res.ok) throw new Error(body.error?.message ?? `HTTP ${res.status}`);
    const text = (body.text ?? "").trim() || "(no speech)";
    run("UPDATE audio_chunks SET transcript = ? WHERE session_id = ? AND seq = ?", text, chunk.session_id, chunk.seq);
    log.info(`transcribed chunk ${chunk.seq} of ${chunk.session_id}: ${text.slice(0, 80)}`);
    return text;
  } catch (err) {
    log.warn(`transcription failed for chunk ${chunk.seq}: ${(err as Error).message}`);
    return null;
  }
}
