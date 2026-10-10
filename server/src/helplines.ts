import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Safety rule 3: numbers come only from data/helplines.json, and an entry without a
// source URL is never shown. Read on every call so the team can edit the file live.
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "helplines.json");

export interface Helpline {
  number: string;
  purpose: string;
  coverage: string;
  sourceUrl: string;
  dateVerified: string;
  ambulance?: boolean;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const isNational = (h: Helpline) => same(h.coverage, "National");

export function verifiedOnly(list: Partial<Helpline>[]): Helpline[] {
  return list.filter(
    (h): h is Helpline => typeof h.number === "string" && typeof h.sourceUrl === "string" && h.sourceUrl.trim() !== "",
  );
}

export function allHelplines(): Helpline[] {
  const raw = JSON.parse(readFileSync(file, "utf8")) as { helplines: Partial<Helpline>[] };
  return verifiedOnly(raw.helplines ?? []);
}

// National numbers plus the given state's numbers.
export function helplinesFor(state?: string, list = allHelplines()): Helpline[] {
  return list.filter((h) => isNational(h) || (state ? same(h.coverage, state) : false));
}

// The state's ambulance number (108 in Assam), otherwise the national 112.
export function ambulanceFor(state?: string, list = allHelplines()): Helpline | null {
  const local = state ? list.find((h) => h.ambulance && same(h.coverage, state)) : undefined;
  return local ?? list.find((h) => h.number === "112" && isNational(h)) ?? null;
}

export function helplineJson(h: Helpline) {
  return { number: h.number, purpose: h.purpose, coverage: h.coverage, sourceUrl: h.sourceUrl, dateVerified: h.dateVerified };
}
