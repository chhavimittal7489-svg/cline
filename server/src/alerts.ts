import { randomUUID } from "node:crypto";
import { config } from "./config.js";
import {
  getAll, getOne, run, type ContactRow, type LocationRow, type MedicalCard, type SessionRow, type UserRow,
} from "./db.js";
import type { Helpline } from "./helplines.js";
import { log } from "./log.js";
import { notify } from "./notify/index.js";
import { startEscalation } from "./agent/escalation.js";

// Safety rule 1: every first alert is a fixed template sent by plain code. No AI here.
export type AlertType = "timer" | "duress" | "lost_contact" | "keyword" | "panic" | "medical" | "battery_low";

// Extra facts some templates need. All come from the phone or data files, never from AI.
export interface AlertExtra {
  keyword?: string;
  address?: string;
  ambulance?: Helpline | null;
  medicalCard?: MedicalCard | null;
}

export interface AlertResult {
  sentTo: string[];
  failedTo: string[];
}

const timeFmt = new Intl.DateTimeFormat("en-IN", {
  timeZone: config.timeZone,
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function formatTime(ms: number): string {
  return timeFmt.format(new Date(ms)).toLowerCase();
}

export function guardianUrl(session: SessionRow): string {
  return `${config.publicBaseUrl}/g/${session.guardian_token}`;
}

function mapsLink(loc: LocationRow): string {
  return `https://maps.google.com/?q=${loc.lat.toFixed(5)},${loc.lng.toFixed(5)}`;
}

function lastLocation(sessionId: string): LocationRow | undefined {
  return getOne<LocationRow>("SELECT lat, lng, accuracy, at FROM locations WHERE session_id = ? ORDER BY at DESC LIMIT 1", sessionId);
}

// Calm, factual wording (safety rule 8).
function whereAndBattery(session: SessionRow, loc: LocationRow | undefined): string {
  const where = loc ? `Last location: ${mapsLink(loc)} (at ${formatTime(loc.at)}).` : "Location not available yet.";
  const battery = session.battery != null ? ` Battery ${session.battery}%.` : "";
  return `${where}${battery}`;
}

const ACTIVITY: Record<SessionRow["kind"], string> = {
  walk: "a walk",
  suspicion: "a time she felt uneasy",
  panic: "an emergency",
  medical: "a medical emergency",
};

function medicalLines(extra: AlertExtra): string {
  const parts: string[] = [];
  if (extra.address) parts.push(`Address: ${extra.address}.`);
  if (extra.ambulance) parts.push(`Her phone opened the dialler with ambulance number ${extra.ambulance.number} (${extra.ambulance.purpose}).`);
  const c = extra.medicalCard;
  if (c) {
    const card = [
      c.bloodGroup && `blood group ${c.bloodGroup}`, c.allergies && `allergies: ${c.allergies}`,
      c.conditions && `conditions: ${c.conditions}`, c.medications && `medications: ${c.medications}`,
      c.emergencyNotes && `notes: ${c.emergencyNotes}`,
    ].filter(Boolean);
    if (card.length) parts.push(`Medical card: ${card.join("; ")}.`);
  }
  return parts.join(" ");
}

export function buildInnerMessage(type: AlertType, name: string, session: SessionRow, now: number, extra: AlertExtra = {}): string {
  const loc = lastLocation(session.id);
  const dest = session.destination ? ` to ${session.destination}` : "";
  const t = formatTime(now);
  const headline = {
    timer: `${name}'s walk timer${dest} ran out at ${t} and she has not checked in.`,
    duress: `${name} may need help. Her walk${dest} was stopped with her emergency PIN at ${t}.`,
    lost_contact: `Lost contact with ${name} at ${t}. Her phone stopped sending updates during ${ACTIVITY[session.kind]}${dest}.`,
    keyword: `${name} may need help. Her phone heard the word "${extra.keyword ?? "help"}" at ${t} and switched to emergency mode.`,
    panic: `${name} pressed the panic button at ${t}.`,
    medical: `${name} needs medical help (${t}). ${medicalLines(extra)}`,
    battery_low: `${name}'s phone battery is low (${t}) during ${ACTIVITY[session.kind]}. If it switches off, the live link keeps her last location.`,
  }[type];
  return `SafeWalk alert: ${headline} ${whereAndBattery(session, loc)} Live link: ${guardianUrl(session)}`;
}

// Wider circle gets location only (no live link). Not sent at all for low battery.
function buildWiderMessage(type: AlertType, name: string, session: SessionRow, now: number, extra: AlertExtra): string | null {
  if (type === "battery_low") return null;
  const loc = lastLocation(session.id);
  const where = loc ? `last known location ${mapsLink(loc)} (at ${formatTime(loc.at)})` : "no location available yet";
  const what = type === "medical" ? "needs medical help" : "may need help";
  const address = type === "medical" && extra.address ? ` Address: ${extra.address}.` : "";
  return `SafeWalk alert: ${name} ${what} (${formatTime(now)}). Her ${where}.${address}`;
}

async function sendToContacts(session: SessionRow, inner: string, wider: string | null): Promise<AlertResult> {
  const contacts = getAll<ContactRow>("SELECT * FROM contacts WHERE user_id = ? ORDER BY position", session.user_id);
  if (contacts.length === 0) log.warn(`no contacts for user ${session.user_id}; alert only logged`, { inner });
  const targets = contacts.filter((c) => c.tier === "inner" || wider);
  const ok = await Promise.all(
    targets.map((c) => notify({ name: c.name, telegramChatId: c.telegram_chat_id }, c.tier === "inner" ? inner : wider!)),
  );
  return {
    sentTo: targets.filter((_, i) => ok[i]).map((c) => c.name),
    failedTo: targets.filter((_, i) => !ok[i]).map((c) => c.name),
  };
}

export async function fireAlert(session: SessionRow, type: AlertType, extra: AlertExtra = {}): Promise<AlertResult> {
  const user = getOne<UserRow>("SELECT * FROM users WHERE id = ?", session.user_id);
  const name = user?.name ?? "SafeWalk user";
  const now = Date.now();
  const inner = buildInnerMessage(type, name, session, now, extra);
  const alertId = randomUUID();
  // Stored before sending, so the alert is on record even if a send hangs.
  run("INSERT INTO alerts (id, session_id, type, message, created_at) VALUES (?, ?, ?, ?, ?)", alertId, session.id, type, inner, now);
  log.info(`ALERT ${type} for session ${session.id}`);
  const result = await sendToContacts(session, inner, buildWiderMessage(type, name, session, now, extra));
  run("UPDATE alerts SET sent_to = ?, failed_to = ? WHERE id = ?",
    JSON.stringify(result.sentTo), JSON.stringify(result.failedTo), alertId);
  // Only AFTER the template went out: the agent adds follow-ups (it can never cancel).
  startEscalation(session.id, type);
  return result;
}

// Sent to the inner circle when heartbeats come back after a lost-contact alert.
export async function sendContactRestored(session: SessionRow): Promise<void> {
  const user = getOne<UserRow>("SELECT * FROM users WHERE id = ?", session.user_id);
  const name = user?.name ?? "SafeWalk user";
  const text = `SafeWalk update: ${name}'s phone is sending updates again (${formatTime(Date.now())}). ${whereAndBattery(session, lastLocation(session.id))} Live link: ${guardianUrl(session)}`;
  await sendToContacts(session, text, null);
}
