import { createTool } from "@cline/sdk";
import { z } from "zod";
import { getAll, getOne, run, type ContactRow, type SessionRow, type UserRow } from "../db.js";
import { helplinesFor } from "../helplines.js";
import { notify } from "../notify/index.js";
import { findNearby } from "../places/nearby.js";
import { addAgentEvent } from "./events.js";
import { formatTime, guardianUrl } from "../alerts.js";

// Tools for the escalation agent. Each is a small function over real data. There is no tool
// that can end, cancel or downgrade an alert (safety rule 2).
export function buildTools(sessionId: string, allowedContactIds: string[]) {
  const session = () => getOne<SessionRow>("SELECT * FROM sessions WHERE id = ?", sessionId)!;

  const getSessionContext = createTool({
    name: "get_session_context",
    description: "Location trail (newest last), battery, alert types, keyword heard and transcript snippets for this emergency.",
    inputSchema: z.object({}),
    async execute() {
      const s = session();
      const user = getOne<UserRow>("SELECT name FROM users WHERE id = ?", s.user_id);
      const trail = getAll<{ lat: number; lng: number; at: number }>(
        "SELECT lat, lng, at FROM (SELECT * FROM locations WHERE session_id = ? ORDER BY at DESC LIMIT 10) ORDER BY at", s.id);
      const alerts = getAll<{ type: string; created_at: number }>("SELECT type, created_at FROM alerts WHERE session_id = ?", s.id);
      return {
        name: user?.name, kind: s.kind, destination: s.destination, battery: s.battery, inSafeZone: !!s.in_safe_zone,
        keyword: s.keyword, snippets: s.snippets ? JSON.parse(s.snippets) : [],
        trail: trail.map((p) => ({ lat: p.lat, lng: p.lng, time: formatTime(p.at) })),
        alerts: alerts.map((a) => ({ type: a.type, time: formatTime(a.created_at) })),
        liveLink: guardianUrl(s),
      };
    },
  });

  const sendNotification = createTool({
    name: "send_notification",
    description: "Send one message to one emergency contact (by contactId from the prompt). Plain calm factual text. Never invent phone numbers or places.",
    inputSchema: z.object({ contactId: z.string(), text: z.string().min(1).max(900) }),
    async execute({ contactId, text }: { contactId: string; text: string }) {
      if (!allowedContactIds.includes(contactId)) return { ok: false, error: "contact not allowed for this step" };
      const c = getOne<ContactRow>("SELECT * FROM contacts WHERE id = ?", contactId);
      if (!c) return { ok: false, error: "unknown contact" };
      const ok = await notify({ name: c.name, telegramChatId: c.telegram_chat_id }, `SafeWalk (AI follow-up): ${text}`);
      addAgentEvent(sessionId, ok ? `Follow-up message sent to ${c.name}` : `Could not reach ${c.name}`);
      return { ok };
    },
  });

  const checkAcks = createTool({
    name: "check_acknowledgements",
    description: "Who has pressed \"I'm on it\" on the live link so far.",
    inputSchema: z.object({}),
    async execute() {
      return getAll("SELECT name, at FROM acks WHERE session_id = ? ORDER BY at", sessionId);
    },
  });

  const findNearbyTool = createTool({
    name: "find_nearby",
    description: "Nearest police stations or hospitals from Google Places. Only use names/numbers returned here.",
    inputSchema: z.object({ type: z.enum(["police", "hospital"]) }),
    async execute({ type }: { type: "police" | "hospital" }) {
      const loc = getOne<{ lat: number; lng: number }>(
        "SELECT lat, lng FROM locations WHERE session_id = ? ORDER BY at DESC LIMIT 1", sessionId);
      if (!loc) return { places: [], note: "no location yet" };
      try {
        return { source: "Google Maps", places: await findNearby(type, loc.lat, loc.lng, 2) };
      } catch (err) {
        return { places: [], error: (err as Error).message };
      }
    },
  });

  const getHelplines = createTool({
    name: "get_helplines",
    description: "Verified helpline numbers (national + Assam) from the official list. Only use numbers returned here.",
    inputSchema: z.object({}),
    async execute() {
      return helplinesFor("Assam").map((h) => ({ number: h.number, purpose: h.purpose, coverage: h.coverage }));
    },
  });

  const getTranscripts = createTool({
    name: "get_transcripts",
    description: "Transcribed panic-mode audio chunks (speech-to-text, may contain errors).",
    inputSchema: z.object({}),
    async execute() {
      return getAll("SELECT seq, transcript FROM audio_chunks WHERE session_id = ? AND transcript IS NOT NULL ORDER BY seq", sessionId);
    },
  });

  const saveSummary = createTool({
    name: "save_summary",
    description: "Save a short factual summary of what the transcripts say, for the family's live page. It is shown labelled as AI and linked to the audio.",
    inputSchema: z.object({ text: z.string().min(1).max(600) }),
    async execute({ text }: { text: string }) {
      run("INSERT INTO summaries (session_id, text, created_at) VALUES (?, ?, ?)", sessionId, text, Date.now());
      addAgentEvent(sessionId, "Wrote an AI summary of the audio for the live page");
      return { ok: true };
    },
  });

  const done = createTool({
    name: "finish",
    description: "Call when this step is done. Give a one-line note of what you did.",
    inputSchema: z.object({ note: z.string().max(300) }),
    lifecycle: { completesRun: true },
    async execute({ note }: { note: string }) {
      return { ok: true, note };
    },
  });

  return [getSessionContext, sendNotification, checkAcks, findNearbyTool, getHelplines, getTranscripts, saveSummary, done];
}
