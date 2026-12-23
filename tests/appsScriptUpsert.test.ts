import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

const source = readFileSync(path.resolve(import.meta.dirname, "../apps-script.js"), "utf8");
const HEAD = ["Name", "Email", "Certificate ID", "Certificate URL", "Status", "Issue Date", "Emailed", "Drive Link", "Created At"];

/** upsertRow from the real script, on a pretend Sheet held as rows of cells. */
function sheetWith(...rows: string[][]) {
  const grid: unknown[][] = [HEAD, ...rows].map((r) => [...HEAD.keys()].map((i) => r[i] ?? ""));
  const sheet = {
    getLastRow: () => grid.length, getLastColumn: () => HEAD.length,
    getRange: (row: number, col: number, n = 1, w = 1) => ({
      getValues: () => grid.slice(row - 1, row - 1 + n).map((r) => r.slice(col - 1, col - 1 + w)),
      setValue(v: unknown) { (grid[row - 1] ??= HEAD.map(() => ""))[col - 1] = v; return this; },
      setFontWeight() { return this; },
    }),
  };
  const ctx: Record<string, unknown> = { console, SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }) } };
  vm.createContext(ctx);
  vm.runInContext(source, ctx);
  const upsert = (row: object, extra: object = { matchBy: "certificateId" }) =>
    (ctx.upsertRow as (p: object) => { action: string })({ spreadsheetId: "s", tabName: "t", row, ...extra }).action;
  return { upsert, rows: () => grid.slice(1).map((r) => r.slice(0, 3)) };
}

describe("rows of automatic certificates", () => {
  it("gives two students who share an email their own rows", () => {
    const s = sheetWith(["Ali", "fam@x.com", "PZ-1"]);
    expect(s.upsert({ name: "Sara", email: "fam@x.com", certificateId: "PZ-2" })).toBe("appended");
    expect(s.rows()).toEqual([["Ali", "fam@x.com", "PZ-1"], ["Sara", "fam@x.com", "PZ-2"]]);
  });
  it("corrects the email in the same row instead of adding another", () => {
    const s = sheetWith(["Ali", "wrong@x.com", "PZ-1"]);
    expect(s.upsert({ name: "Ali", email: "right@x.com", certificateId: "PZ-1" })).toBe("updated");
    expect(s.rows()).toEqual([["Ali", "right@x.com", "PZ-1"]]);
  });
  it("leaves rows written by hand on the usual rule", () => {
    const s = sheetWith(["Ali K", "ali@x.com", ""]);
    expect(s.upsert({ name: "Ali Khan", email: "ali@x.com", certificateId: "PZ-1" }, {})).toBe("updated");
    expect(s.rows()).toEqual([["Ali K", "ali@x.com", "PZ-1"]]);
  });
});
