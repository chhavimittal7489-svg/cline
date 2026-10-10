import { createReadStream, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import multipart from "@fastify/multipart";
import { z } from "zod";
import { dataDir, getOne, run, type AudioChunkRow } from "../db.js";
import { log } from "../log.js";
import { authUser } from "./common.js";
import { ownSession } from "../sessionStore.js";
import { onAudioChunk } from "../agent/summary.js";

const MAX_CHUNK_BYTES = 2 * 1024 * 1024;

const chunkFields = z.object({
  seq: z.coerce.number().int().min(0).max(100_000),
  startedAt: z.coerce.number().int().min(0),
  durationMs: z.coerce.number().int().min(0).max(120_000),
});

// Panic-mode audio chunks (lane 1). Files under server/data/audio/<sessionId>/ (gitignored).
export async function audioRoutes(app: FastifyInstance) {
  // Registered inside this plugin only, so other lanes can register their own.
  await app.register(multipart, { limits: { fileSize: MAX_CHUNK_BYTES, files: 1, fields: 10 } });

  // One ~10 s chunk. Idempotent by seq: a retry keeps the first file and says duplicate.
  app.post<{ Params: { id: string } }>("/sessions/:id/audio", async (req, reply) => {
    const user = authUser(req, reply);
    if (!user) return;
    const s = ownSession(req, reply, user);
    if (!s) return;
    if (s.kind !== "panic") return reply.code(409).send({ error: "not a panic session" });
    if (!req.isMultipart()) return reply.code(400).send({ error: "expected multipart/form-data" });

    const fields: Record<string, string> = {};
    let audio: { data: Buffer; mime: string; filename: string } | undefined;
    for await (const part of req.parts()) {
      if (part.type === "file") audio = { data: await part.toBuffer(), mime: part.mimetype, filename: part.filename };
      else fields[part.fieldname] = String(part.value);
    }
    const meta = chunkFields.parse(fields);
    if (!audio || audio.data.length === 0) return reply.code(400).send({ error: "missing audio file" });

    const ext = /\.(m4a|mp4|aac|3gp|webm|wav|mp3|ogg)$/i.exec(audio.filename)?.[1]?.toLowerCase() ?? "m4a";
    const rel = path.join("audio", s.id, `${String(meta.seq).padStart(5, "0")}.${ext}`);
    // Claim the seq first, so two concurrent retries can't both write.
    const inserted = run(
      `INSERT OR IGNORE INTO audio_chunks (session_id, seq, started_at, duration_ms, file, mime, bytes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      s.id, meta.seq, meta.startedAt, meta.durationMs, rel, audio.mime || "audio/mp4", audio.data.length, Date.now(),
    ).changes;
    if (!inserted) return { ok: true, seq: meta.seq, duplicate: true };
    try {
      mkdirSync(path.join(dataDir, "audio", s.id), { recursive: true });
      writeFileSync(path.join(dataDir, rel), audio.data);
    } catch (err) {
      run("DELETE FROM audio_chunks WHERE session_id = ? AND seq = ?", s.id, meta.seq);
      rmSync(path.join(dataDir, rel), { force: true });
      throw err;
    }
    log.info(`audio chunk ${meta.seq} saved for session ${s.id} (${audio.data.length} bytes)`);
    onAudioChunk(s.id, meta.seq); // background: transcribe + AI summary
    return { ok: true, seq: meta.seq, duplicate: false };
  });

  // Audio for the guardian page player. The guardian token in the URL is the secret.
  app.get<{ Params: { token: string; seq: string } }>("/g/:token/audio/:seq", async (req, reply) => {
    const seq = Number(req.params.seq);
    const chunk = Number.isInteger(seq)
      ? getOne<AudioChunkRow>(
        `SELECT a.* FROM audio_chunks a JOIN sessions s ON s.id = a.session_id
         WHERE s.guardian_token = ? AND a.seq = ?`, req.params.token, seq)
      : undefined;
    if (!chunk) return reply.code(404).send({ error: "audio not found" });
    reply.type(chunk.mime);
    return reply.send(createReadStream(path.join(dataDir, chunk.file)));
  });
}
