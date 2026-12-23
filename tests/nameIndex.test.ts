import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

const h = vi.hoisted(() => ({ reads: 0, fail: false, tags: [] as string[], docs: [] as { id: string; data: Record<string, unknown> }[] }));

vi.mock("next/cache", () => ({
  unstable_cache: (fn: () => unknown) => fn,
  revalidateTag: (tag: string) => { h.tags.push(tag); },
}));
vi.mock("@/lib/firebase.admin", () => {
  const q = {
    collection: () => q, doc: () => q, select: () => q,
    get: async () => {
      h.reads++;
      if (h.fail) throw new Error("boom");
      return { docs: h.docs.map((d) => ({ id: d.id, data: () => d.data })) };
    },
  };
  return { getAdminDb: () => q };
});

import { programNames, namesChanged } from "@/lib/nameIndex";

beforeEach(() => {
  h.reads = 0; h.fail = false; h.tags = [];
  h.docs = [
    { id: "a", data: { name: "Dr.Ansa Saleem", certificateId: "PZ-1" } },
    { id: "b", data: { name: "Not Issued", certificateId: "" } },
  ];
  namesChanged("db1");
  h.tags = [];
});

describe("programNames", () => {
  it("leaves out people without an issued certificate", async () => {
    expect((await programNames("db1")).map((p) => p._docId)).toEqual(["a"]);
  });
  it("shares one read between concurrent and repeat searches", async () => {
    await Promise.all([programNames("db1"), programNames("db1")]);
    await programNames("db1");
    expect(h.reads).toBe(1);
  });
  it("reads again after namesChanged, and clears the shared cache tag", async () => {
    await programNames("db1");
    namesChanged("db1");
    await programNames("db1");
    expect(h.reads).toBe(2);
    expect(h.tags).toEqual(["names:db1"]);
  });
  it("does not remember a failed read", async () => {
    h.fail = true;
    await expect(programNames("db1")).rejects.toThrow("boom");
    h.fail = false;
    expect(await programNames("db1")).toHaveLength(1);
  });
});

describe("every route that writes participants refreshes the name index", () => {
  it.each([
    "app/api/participants/route.ts",
    "app/api/participants/[id]/route.ts",
    "app/api/participants/batch-update/route.ts",
    "app/api/participants/bulk-delete/route.ts",
    "app/api/sheets/sync/route.ts",
    "lib/certCascade.ts",
  ])("%s", (file) => {
    expect(readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8")).toMatch(/namesChanged\(/);
  });
});
