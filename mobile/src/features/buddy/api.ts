import { api } from "@/lib/api";

export interface BuddyMe { verified: boolean; email: string | null }
export interface Departure {
  id: string; from: string; to: string; leavesAt: number; note: string | null; name: string; sameRoute: boolean;
}
export interface Mine { id: string; from: string; to: string; leavesAt: number; status: string }
export interface Match {
  id: string; requestId: string; from: string; to: string; leavesAt: number;
  role: "owner" | "joiner"; status: "pending" | "accepted" | "declined"; otherName: string;
}

export const buddyApi = {
  me: () => api.get<BuddyMe>("/buddy/me"),
  startEmail: (email: string) => api.post("/buddy/email/start", { email }),
  verify: (email: string, code: string) => api.post("/buddy/email/verify", { email, code }),
  list: () => api.get<{ requests: Departure[]; mine: Mine[] }>("/buddy/requests"),
  create: (from: string, to: string, leavesAt: number) => api.post("/buddy/requests", { from, to, leavesAt }),
  join: (id: string) => api.post(`/buddy/requests/${id}/join`),
  matches: () => api.get<{ matches: Match[] }>("/buddy/matches"),
  accept: (id: string) => api.post(`/buddy/matches/${id}/accept`),
  decline: (id: string) => api.post(`/buddy/matches/${id}/decline`),
};

export const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
