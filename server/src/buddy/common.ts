import { getAll, getOne, type ContactRow, type UserRow } from "../db.js";
import { notify } from "../notify/index.js";
import "./tables.js";

export const domain = () => (process.env.INSTITUTE_EMAIL_DOMAIN ?? "iitg.ac.in").replace(/^@/, "").toLowerCase();
export const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

export interface BuddyRow { user_id: string; email: string | null; verified: number; code: string | null; code_expires: number | null; tries: number }
export interface RequestRow { id: string; user_id: string; from_place: string; to_place: string; leaves_at: number; note: string | null; status: string }
export interface MatchRow { id: string; request_id: string; joiner_id: string; status: string; created_at: number }

export const buddyOf = (userId: string) => getOne<BuddyRow>("SELECT * FROM buddy_profiles WHERE user_id = ?", userId);
export const verified = (userId: string) => !!buddyOf(userId)?.verified;
export const nameOf = (userId: string) => getOne<UserRow>("SELECT name FROM users WHERE id = ?", userId)?.name ?? "Someone";

export async function tellInnerCircle(userId: string, text: string) {
  const contacts = getAll<ContactRow>("SELECT * FROM contacts WHERE user_id = ? AND tier = 'inner'", userId);
  await Promise.all(contacts.map((c) => notify({ name: c.name, telegramChatId: c.telegram_chat_id }, text)));
}
