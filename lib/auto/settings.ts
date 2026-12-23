import { getAdminDb } from "@/lib/firebase.admin";
import { isAutoKind, type AutoKind } from "@/lib/auto/types";

/** Off: nothing is made. Test: only for the listed emails. Live: for every student. */
export type AutoMode = "off" | "test" | "live";

export interface AutoSettings {
  mode: AutoMode;
  testEmails: string[];
  /** One of BREVO_SENDERS. */
  sender: string;
  /** Fixed template per kind of certificate. */
  slots: Partial<Record<AutoKind, string>>;
  /** Fixed template for programs made by hand, by sub-category ("Ambassadors"). */
  bySubCategory: Record<string, string>;
  /** Google accounts that may edit the Sheets the app makes. */
  sheetEditors: string[];
}

export const SETTINGS_PATH = ["certSettings", "automatic"] as const;
const DEFAULT_EDITORS = ["pz.academy9@gmail.com"];

const normEmail = (e: string) => e.trim().toLowerCase();
const emails = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((e): e is string => typeof e === "string").map(normEmail).filter((e) => e.includes("@")))] : [];
const strings = (v: unknown) =>
  Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));

/** Anything missing or unreadable falls back to the safe choice: off. */
export function readSettings(raw: unknown): AutoSettings {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    mode: o.mode === "test" || o.mode === "live" ? o.mode : "off",
    testEmails: emails(o.testEmails),
    sender: typeof o.sender === "string" ? normEmail(o.sender) : "",
    slots: Object.fromEntries(Object.entries(strings(o.slots)).filter(([k]) => isAutoKind(k))),
    bySubCategory: strings(o.bySubCategory),
    sheetEditors: Array.isArray(o.sheetEditors) ? emails(o.sheetEditors) : [...DEFAULT_EDITORS],
  };
}

/**
 * Applies one change. Only what is in it is touched, so a page left open with
 * old settings cannot undo newer ones, above all not switch the mode back on.
 * For slots and bySubCategory that goes per entry; "" clears one.
 */
export function mergeSettings(now: AutoSettings, patch: Record<string, unknown>): AutoSettings {
  const map = (key: "slots" | "bySubCategory") => ({ ...now[key], ...(patch[key] && typeof patch[key] === "object" ? patch[key] : {}) });
  return readSettings({ ...now, ...patch, slots: map("slots"), bySubCategory: map("bySubCategory") });
}

export async function getAutoSettings(): Promise<AutoSettings> {
  return readSettings((await getAdminDb().collection(SETTINGS_PATH[0]).doc(SETTINGS_PATH[1]).get()).data());
}

/** The last gate before anything is written or sent, whatever the academy asked for. */
export function emailAllowed(s: AutoSettings, email: string): boolean {
  if (s.mode === "live") return true;
  return s.mode === "test" && s.testEmails.includes(normEmail(email));
}
