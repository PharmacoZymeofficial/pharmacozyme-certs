import type { Firestore } from "firebase-admin/firestore";
import { cleanText, isAutoKind, isSafeId, parseModule, programDocId, programInfo, type AutoKind, type AutoModule } from "@/lib/auto/types";

/**
 * Makes the places certificates go: one private Sheet per course, and per
 * certificate one tab in it and one program list. Asking again changes nothing.
 */
export interface PrepareItem { kind: AutoKind; module: AutoModule | null }
export interface PrepareRequest { courseId: string; programTitle: string; items: PrepareItem[] }
export interface PrepareDeps {
  db: Firestore;
  callScript(action: string, payload: Record<string, unknown>): Promise<{ spreadsheetId?: string; error?: string }>;
  /** Google accounts that may edit the Sheet. Asked only when something must be made. */
  editors(): Promise<string[]>;
  now(): Date;
}
export interface Prepared { sheetId: string; lists: { id: string; tab: string }[] }

/** Another call is setting up the same course right now. */
export class PrepareBusy extends Error {
  constructor() { super("This course is already being set up."); }
}

const LEASE_MS = 90_000;
const MAX_ITEMS = 60;
const idOf = (courseId: string, i: PrepareItem) => programDocId(i.kind, courseId, i.module?.id ?? null);

export function parsePrepareRequest(v: unknown): { ok: true; value: PrepareRequest } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const programTitle = cleanText(o.programTitle);
  if (!isSafeId(o.courseId)) return no("The course id is not valid.");
  if (!programTitle || programTitle.length > 200) return no("The program title is missing or too long.");
  if (!Array.isArray(o.items) || o.items.length === 0 || o.items.length > MAX_ITEMS) return no("The list of certificates is empty or too long.");

  const items: PrepareItem[] = [];
  for (const raw of o.items as Record<string, unknown>[]) {
    if (!isAutoKind(raw?.kind)) return no("Unknown kind of certificate.");
    const mod = raw.kind === "module_completion" ? parseModule(raw.module) : null;
    if (raw.kind === "module_completion" && !mod) return no("The module details are missing.");
    items.push({ kind: raw.kind, module: mod });
  }
  const courseId = o.courseId;
  if (new Set(items.map((i) => idOf(courseId, i))).size !== items.length) return no("The same certificate is listed twice.");
  return { ok: true, value: { courseId, programTitle, items } };
}

/** Google treats tab names that differ only in case as the same. */
function freeTab(wanted: string, used: Set<string>): string {
  let tab = wanted;
  for (let n = 2; used.has(tab.toLowerCase()); n++) tab = `${wanted} (${n})`;
  used.add(tab.toLowerCase());
  return tab;
}

export async function prepareProgram(r: PrepareRequest, deps: PrepareDeps): Promise<Prepared> {
  const program = deps.db.collection("autoPrograms").doc(r.courseId);
  const lists = r.items.map((item) => {
    const id = idOf(r.courseId, item);
    return { id, item, ref: deps.db.collection("databases").doc(id) };
  });

  const plan = await deps.db.runTransaction(async (tx) => {
    const [saved, ...docs] = await Promise.all([tx.get(program), ...lists.map((l) => tx.get(l.ref))]);
    const sheetId: string = saved.data()?.sheetId ?? "";
    const tabs: Record<string, string> = { ...saved.data()?.tabs };
    const missing = lists.filter((_, i) => !docs[i].exists);
    if (sheetId && missing.length === 0) return { sheetId, tabs, missing };

    const now = deps.now().getTime();
    if ((saved.data()?.leaseUntil ?? 0) > now) throw new PrepareBusy();
    const used = new Set(Object.values(tabs).map((t) => t.toLowerCase()));
    for (const l of missing) {
      tabs[l.id] ??= freeTab(programInfo(l.item.kind, r.programTitle, l.item.module?.number ?? null).tab, used);
    }
    tx.set(program, { leaseUntil: now + LEASE_MS }, { merge: true });
    return { sheetId, tabs, missing };
  });

  const done = (sheetId: string): Prepared => ({ sheetId, lists: lists.map((l) => ({ id: l.id, tab: plan.tabs[l.id] })) });
  if (plan.sheetId && plan.missing.length === 0) return done(plan.sheetId);

  try {
    const res = await deps.callScript("prepareAutoSheet", {
      spreadsheetId: plan.sheetId,
      title: `${r.programTitle} - Automatic certificates`,
      tabs: plan.missing.map((l) => plan.tabs[l.id]),
      editors: await deps.editors(),
    });
    // The script reports its own failures as a normal answer.
    if (res?.error || !res?.spreadsheetId) throw new Error(res?.error || "Google did not return a Sheet.");
    const sheetId = res.spreadsheetId;

    await deps.db.runTransaction(async (tx) => {
      for (const { id, item, ref } of plan.missing) {
        const info = programInfo(item.kind, r.programTitle, item.module?.number ?? null);
        tx.set(ref, {
          name: info.name, category: "General", subCategory: info.subCategory, topic: r.programTitle, description: "",
          participantCount: 0, certificateCount: 0, createdAt: deps.now().toISOString(),
          isLive: false, // public only with its first real certificate
          sheetId, sheetTabName: plan.tabs[id], linkedSheet: true, autoKind: item.kind, autoCourseId: r.courseId,
        });
      }
      tx.set(program, { title: r.programTitle, sheetId, tabs: plan.tabs, leaseUntil: 0 }, { merge: true });
    });
    return done(sheetId);
  } catch (e) {
    await program.set({ leaseUntil: 0 }, { merge: true }).catch(() => {});
    throw e;
  }
}
