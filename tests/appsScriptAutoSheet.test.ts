import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const source = readFileSync(path.resolve(import.meta.dirname, "../apps-script.js"), "utf8");

/** Loads the script with a pretend SpreadsheetApp. Any DriveApp use throws: sharing by link must never happen. */
function load(existing?: { tabs: string[]; editors: string[]; owner?: string }) {
  const log = { created: [] as string[], added: [] as string[], headers: [] as string[], drive: 0, locks: 0 };
  const sheet = (name: string) => ({
    name, getName() { return this.name; }, setName(n: string) { this.name = n; return this; },
    getRange() { return { setValues: () => { log.headers.push(this.name); }, setFontWeight: () => {} }; }, autoResizeColumns() {},
  });
  const book = (id: string, tabs: string[], editors: string[], owner: string) => {
    const sheets = tabs.map(sheet);
    return {
      getId: () => id, getSheets: () => sheets, getOwner: () => ({ getEmail: () => owner }),
      getSheetByName: (n: string) => sheets.find((s) => s.name.toLowerCase() === n.toLowerCase()) ?? null,
      insertSheet: (n: string) => { const s = sheet(n); sheets.push(s); return s; },
      getEditors: () => editors.map((e) => ({ getEmail: () => e })),
      addEditor: (e: string) => { if (e === "broken@example.com") throw new Error("Invalid email"); editors.push(e); log.added.push(e); },
    };
  };
  const books: Record<string, ReturnType<typeof book>> = {};
  if (existing) books.old = book("old", existing.tabs, existing.editors, existing.owner ?? "me@example.com");
  const ctx: Record<string, unknown> = {
    console: { log() {}, warn() {}, error() {} },
    SpreadsheetApp: {
      create: (title: string) => { log.created.push(title); return (books.new = book("new", ["Sheet1"], [], "me@example.com")); },
      openById: (id: string) => { if (!books[id]) throw new Error("not found"); return books[id]; },
    },
    DriveApp: new Proxy({}, { get() { log.drive++; throw new Error("DriveApp used"); } }),
    LockService: { getScriptLock: () => ({ waitLock: () => { log.locks++; }, releaseLock() {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (t: string) => ({ text: t, setMimeType() { return this; } }) },
  };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  const post = (body: unknown) => JSON.parse((ctx.doPost as (e: unknown) => { text: string })({ postData: { contents: JSON.stringify(body) } }).text);
  return { log, books, post };
}
const ask = (o = {}) => ({ action: "prepareAutoSheet", title: "Pharma - Automatic certificates", tabs: ["Course", "Module 1"], editors: ["pz@example.com"], ...o });

describe("prepareAutoSheet", () => {
  it("makes a private Sheet with the tabs, headers and editor", () => {
    const { log, books, post } = load();
    expect(post(ask())).toEqual({ success: true, spreadsheetId: "new" });
    expect(books.new.getSheets().map((s) => s.name)).toEqual(["Course", "Module 1"]);
    expect(log).toMatchObject({ created: ["Pharma - Automatic certificates"], headers: ["Course", "Module 1"], added: ["pz@example.com"], drive: 0, locks: 1 });
  });
  it("adds only what an existing Sheet lacks", () => {
    const { log, books, post } = load({ tabs: ["Course", "Notes"], editors: ["PZ@example.com"] });
    expect(post(ask({ spreadsheetId: "old" }))).toEqual({ success: true, spreadsheetId: "old" });
    expect(books.old.getSheets().map((s) => s.name)).toEqual(["Course", "Notes", "Module 1"]);
    expect(log).toMatchObject({ created: [], headers: ["Module 1"], added: [], drive: 0 });
  });
  it("does not add the owner, and one bad address does not stop the rest", () => {
    const { log, post } = load();
    expect(post(ask({ editors: ["me@example.com", "broken@example.com", "pz@example.com"] })).success).toBe(true);
    expect(log.added).toEqual(["pz@example.com"]);
  });
});
