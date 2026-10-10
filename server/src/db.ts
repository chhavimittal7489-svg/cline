import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// server/data/ is gitignored. Delete safewalk.db to start fresh.
export const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data");
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "safewalk.db"));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 3000;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  escalation_wait_seconds INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('inner', 'wider')),
  position INTEGER NOT NULL,
  link_code TEXT NOT NULL UNIQUE,
  telegram_chat_id TEXT,
  created_at INTEGER NOT NULL
);

-- status: active | duress (looks ended on the phone, still watched) | ended
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  status TEXT NOT NULL,
  destination TEXT,
  guardian_token TEXT NOT NULL UNIQUE,
  timer_ends_at INTEGER,
  timer_alerted INTEGER NOT NULL DEFAULT 0,
  in_safe_zone INTEGER NOT NULL DEFAULT 0,
  battery INTEGER,
  last_heartbeat_at INTEGER NOT NULL,
  lost_contact INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  accuracy REAL,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_locations_session ON locations(session_id, at);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS acks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  contact_id TEXT,
  name TEXT NOT NULL,
  at INTEGER NOT NULL
);

-- Panic-mode audio, 10 s per chunk. Files live in server/data/audio/<session_id>/.
CREATE TABLE IF NOT EXISTS audio_chunks (
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  duration_ms INTEGER NOT NULL,
  file TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  transcript TEXT,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (session_id, seq)
);

-- AI summaries (written by the agent later; always shown labelled, with the audio link).
CREATE TABLE IF NOT EXISTS summaries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
`);

// Columns added after Phase 1. ALTER TABLE keeps existing safewalk.db files working.
function addColumn(table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn("users", "medical_card", "TEXT"); // JSON, see MedicalCard
addColumn("sessions", "expires_at", "INTEGER"); // suspicion mode auto-off time
addColumn("sessions", "keyword", "TEXT"); // keyword that triggered panic
addColumn("sessions", "snippets", "TEXT"); // JSON: recent speech snippets sent with the keyword
addColumn("alerts", "sent_to", "TEXT"); // JSON array of contact names reached
addColumn("alerts", "failed_to", "TEXT"); // JSON array of contact names not reached

export interface MedicalCard {
  bloodGroup?: string;
  allergies?: string;
  conditions?: string;
  medications?: string;
  emergencyNotes?: string;
  homeAddress?: string;
}

export interface UserRow {
  id: string;
  token: string;
  name: string;
  escalation_wait_seconds: number;
  medical_card: string | null;
  created_at: number;
}

export function medicalCardOf(user: Pick<UserRow, "medical_card">): MedicalCard | null {
  return user.medical_card ? (JSON.parse(user.medical_card) as MedicalCard) : null;
}

export interface ContactRow {
  id: string;
  user_id: string;
  name: string;
  tier: "inner" | "wider";
  position: number;
  link_code: string;
  telegram_chat_id: string | null;
  created_at: number;
}

export type SessionKind = "walk" | "suspicion" | "panic" | "medical";

export interface SessionRow {
  id: string;
  user_id: string;
  kind: SessionKind;
  status: "active" | "duress" | "ended";
  expires_at: number | null;
  keyword: string | null;
  snippets: string | null;
  destination: string | null;
  guardian_token: string;
  timer_ends_at: number | null;
  timer_alerted: number;
  in_safe_zone: number;
  battery: number | null;
  last_heartbeat_at: number;
  lost_contact: number;
  created_at: number;
  ended_at: number | null;
}

export interface LocationRow {
  lat: number;
  lng: number;
  accuracy: number | null;
  at: number;
}

export interface AlertRow {
  id: string;
  session_id: string;
  type: string;
  message: string;
  sent_to: string | null;
  failed_to: string | null;
  created_at: number;
}

export interface AudioChunkRow {
  session_id: string;
  seq: number;
  started_at: number;
  duration_ms: number;
  file: string;
  mime: string;
  bytes: number;
  transcript: string | null;
  created_at: number;
}

// node:sqlite returns loosely typed rows; these helpers give them our row types.
export function getOne<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function getAll<T>(sql: string, ...params: (string | number | null)[]): T[] {
  return db.prepare(sql).all(...params) as unknown as T[];
}

export function run(sql: string, ...params: (string | number | null)[]) {
  return db.prepare(sql).run(...params);
}
