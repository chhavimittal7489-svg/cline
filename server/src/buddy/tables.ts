import { db } from "../db.js";

// Walking-buddy tables (own module, CREATE IF NOT EXISTS).
db.exec(`
CREATE TABLE IF NOT EXISTS buddy_profiles (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email TEXT,
  verified INTEGER NOT NULL DEFAULT 0,
  code TEXT,
  code_expires INTEGER,
  tries INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS buddy_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_place TEXT NOT NULL,
  to_place TEXT NOT NULL,
  leaves_at INTEGER NOT NULL,
  note TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS buddy_matches (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES buddy_requests(id) ON DELETE CASCADE,
  joiner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL
);`);
