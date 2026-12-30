import type { Firestore } from "firebase-admin/firestore";
import { cleanText, isAutoKind, isSafeId, parseModule, programDocId, programInfo, type AutoKind, type AutoModule } from "@/lib/auto/types";

/**
 * Makes the places certificates go: per certificate one program list, and one
 * tab in the batch's own Sheet. Without a Sheet, a private one is made.
 * Asking again changes nothing.
 */
export interface PrepareItem { kind: AutoKind; module: AutoModule | null; /** Name of its tab in the Sheet. */ tab?: string }
export interface PrepareRequest {
  courseId: string;
  programTitle: string;
  items: PrepareItem[];
  /** Batches keep their own lists. `batch` is its name, for people. */
  batchId?: string;
  batch?: string;
  /** The batch's own Google Sheet: only tabs are added to it. */
  sheetId?: string;
}
export interface PrepareDeps {
  db: Firestore;
  callScript(action: string, payload: Record<string, unknown>): Promise<{ spreadsheetId?: string; error?: string }>;
  /** Google accounts that may edit a Sheet made here. Asked only when something must be made. */
  editors(): Promise<string[]>;
  now(): Date;
}
export interface Prepared { sheetId: string; lists: { id: string; tab: string }[] }

/** Another call is setting up the same course right now. */
export class PrepareBusy extends Error {
  constructor() { super("This course is already being set up."); }
}

/** The batch's own Sheet did not open. */
export class SheetProblem extends Error {}

const LEASE_MS = 90_000;
const MAX_ITEMS = 60;
const MAX_TAB = 100;
const SHEET_ID = /^[A-Za-z0-9_-]{20,100}$/;
const idOf = (ownerId: string, i: PrepareItem) => programDocId(i.kind, ownerId, i.module?.id ?? null);

export function parsePrepareRequest(v: unknown): { ok: true; value: PrepareRequest } | { ok: false; reason: string } {
  const no = (reason: string) => ({ ok: false as const, reason });
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const programTitle = cleanText(o.programTitle);
  if (!isSafeId(o.courseId)) return no("The course id is not valid.");
  if (!programTitle || programTitle.length > 200) return no("The program title is missing or too long.");
  if (o.batchId !== undefined && !isSafeId(o.batchId)) return no("The batch id is not valid.");
  const batch = cleanText(o.batch);
  if (batch.length > 200) return no("The batch name is too long.");
  if (o.sheetId !== undefined && (typeof o.sheetId !== "string" || !SHEET_ID.test(o.sheetId))) return no("The Google Sheet id is not valid.");
  // Lists kept per course would send every batch to the first one's Sheet.
  if (o.sheetId !== undefined && o.batchId === undefined) return no("A Google Sheet needs its batch.");
  if (!Array.isArray(o.items) || o.items.length === 0 || o.items.length > MAX_ITEMS) return no("The list of certificates is empty or too long.");

  const items: PrepareItem[] = [];
  for (const raw of o.items as Record<string, unknown>[]) {
    if (!isAutoKind(raw?.kind)) return no("Unknown kind of certificate.");
    const mod = raw.kind === "module_completion" ? parseModule(raw.module) : null;
    if (raw.kind === "module_completion" && !mod) return no("The module details are missing.");
    const tab = cleanText(raw.tab);
    if (raw.tab !== undefined && (!tab || tab.length > MAX_TAB)) return no("A tab name is empty or too long.");
    items.push({ kind: raw.kind, module: mod, ...(tab ? { tab } : {}) });
  }
  const courseId = o.courseId;
  if (new Set(items.map((i) => idOf(courseId, i))).size !== items.length) return no("The same certificate is listed twice.");
  const tabs = items.flatMap((i) => (i.tab ? [i.tab.toLowerCase()] : []));
  if (new Set(tabs).size !== tabs.length) return no("Two certificates have the same tab name.");
  return {
    ok: true,
    value: {
      courseId, programTitle, items, ...(batch ? { batch } : {}),
      ...(o.batchId !== undefined ? { batchId: o.batchId as string } : {}), ...(o.sheetId !== undefined ? { sheetId: o.sheetId as string } : {}),
    },
  };
}

/** Google treats tab names that differ only in case as the same. */
function freeTab(wanted: string, used: Set<string>): string {
  let tab = wanted;
  for (let n = 2; used.has(tab.toLowerCase()); n++) tab = `${wanted} (${n})`;
  used.add(tab.toLowerCase());
  return tab;
}

export async function prepareProgram(r: PrepareRequest, deps: PrepareDeps): Promise<Prepared> {
  const ownerId = r.batchId ?? r.courseId;
  const program = deps.db.collection("autoPrograms").doc(ownerId);
  const listsName = [r.programTitle, ...(r.batch ? [r.batch] : [])].join(" - ");
  const lists = r.items.map((item) => {
    const id = idOf(ownerId, item);
    return { id, item, ref: deps.db.collection("databases").doc(id) };
  });

  const plan = await deps.db.runTransaction(async (tx) => {
    const [saved, ...docs] = await Promise.all([tx.get(program), ...lists.map((l) => tx.get(l.ref))]);
    const savedSheet: string = saved.data()?.sheetId ?? "";
    const sheetId = r.sheetId ?? savedSheet;
    // Remembered: a later call may leave the Sheet out, and it is still not ours to share.
    const ownSheet = !!r.sheetId || saved.data()?.ownSheet === true;
    const moved = !!savedSheet && sheetId !== savedSheet;
    const tabs: Record<string, string> = { ...saved.data()?.tabs };
    const missing = lists.filter((_, i) => !docs[i].exists);
    if (savedSheet && !moved && missing.length === 0) return { sheetId, tabs, missing, moved, ownSheet, ready: true };

    const now = deps.now().getTime();
    if ((saved.data()?.leaseUntil ?? 0) > now) throw new PrepareBusy();
    const used = new Set(Object.values(tabs).map((t) => t.toLowerCase()));
    for (const l of missing) {
      tabs[l.id] ??= freeTab(l.item.tab ?? programInfo(l.item.kind, listsName, l.item.module?.number ?? null).tab, used);
    }
    tx.set(program, { leaseUntil: now + LEASE_MS }, { merge: true });
    return { sheetId, tabs, missing, moved, ownSheet, ready: false };
  });

  const done = (sheetId: string): Prepared => ({ sheetId, lists: lists.map((l) => ({ id: l.id, tab: plan.tabs[l.id] })) });
  if (plan.ready) return done(plan.sheetId);

  try {
    const res = await deps.callScript("prepareAutoSheet", {
      spreadsheetId: plan.sheetId,
      title: `${r.programTitle} - Automatic certificates`,
      tabs: plan.moved ? Object.values(plan.tabs) : plan.missing.map((l) => plan.tabs[l.id]),
      editors: plan.ownSheet ? [] : await deps.editors(), // who may see the batch's own Sheet is its owner's choice
    });
    // The script reports its own failures as a normal answer.
    if (res?.error || !res?.spreadsheetId) {
      const why = res?.error || "Google did not return a Sheet.";
      throw plan.ownSheet ? new SheetProblem(why) : new Error(why);
    }
    const sheetId = res.spreadsheetId;

    await deps.db.runTransaction(async (tx) => {
      const made = new Set(plan.missing.map((l) => l.id));
      const older = plan.moved ? Object.keys(plan.tabs).filter((id) => !made.has(id)) : [];
      const olderLists = await Promise.all(older.map((id) => tx.get(deps.db.collection("databases").doc(id))));
      for (const d of olderLists) if (d.exists) tx.update(d.ref, { sheetId });
      for (const { id, item, ref } of plan.missing) {
        const info = programInfo(item.kind, listsName, item.module?.number ?? null);
        tx.set(ref, {
          name: info.name, category: "General", subCategory: info.subCategory, topic: r.programTitle, description: "",
          participantCount: 0, certificateCount: 0, createdAt: deps.now().toISOString(),
          isLive: false, // public only with its first real certificate
          sheetId, sheetTabName: plan.tabs[id], linkedSheet: true, autoKind: item.kind, autoCourseId: r.courseId,
        });
      }
      tx.set(program, { title: r.programTitle, sheetId, tabs: plan.tabs, ownSheet: plan.ownSheet, leaseUntil: 0 }, { merge: true });
    });
    return done(sheetId);
  } catch (e) {
    await program.set({ leaseUntil: 0 }, { merge: true }).catch(() => {});
    throw e;
  }
}
