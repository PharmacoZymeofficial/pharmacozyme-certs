import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { fakeFirestore } from "./helpers/fakeFirestore";

const h = vi.hoisted(() => ({ fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>, role: "admin", script: 0 }));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/requireAdmin", () => ({ requireAdmin: async () => ({ ok: true, session: { role: h.role } }) }));
vi.mock("@/lib/appsScript", () => ({ appsScriptConfigured: () => true, callAppsScript: async () => { h.script++; return {}; } }));

import * as list from "@/app/api/templates/route";
import * as one from "@/app/api/templates/[id]/route";

const req = (method: string, url: string, body?: unknown) => new Request(`http://x${url}`, { method, ...(body ? { body: JSON.stringify(body) } : {}) }) as unknown as NextRequest;
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const positions = { name: { x: 9, y: 9 } };
const attempts = (id: string): [string, () => Promise<Response>][] => [
  ["moving boxes", () => list.PUT(req("PUT", "/api/templates", { id, positions }))],
  ["deleting", () => list.DELETE(req("DELETE", `/api/templates?id=${id}`))],
  ["deleting by address", () => one.DELETE(req("DELETE", `/api/templates/${id}`), params(id))],
  ["changing anything else", () => one.PUT(req("PUT", `/api/templates/${id}`, { id, name: "Other name" }))],
  ["changing it through another address", () => one.PUT(req("PUT", "/api/templates/free", { id, description: "x", category: "General" }))],
];

beforeEach(() => {
  h.role = "admin"; h.script = 0;
  h.fs = fakeFirestore({
    "certSettings/automatic": { mode: "off", slots: { webinar: "used" } },
    "certificateTemplates/used": { name: "Webinar", driveFileId: "d1", positions: {} },
    "certificateTemplates/free": { name: "Other", driveFileId: "d2", positions: {} },
  });
});

describe("a template in use for automatic certificates", () => {
  it.each(attempts("used").map(([what], i) => [what, i] as const))("refuses staff %s", async (_, i) => {
    const before = structuredClone(h.fs.docs.get("certificateTemplates/used"));
    const r = await attempts("used")[i][1]();
    expect(r.status).toBe(403);
    expect((await r.json()).error).toMatch(/main admin/);
    expect(h.fs.docs.get("certificateTemplates/used")).toEqual(before);
    expect(h.script).toBe(0);
  });
  it.each(attempts("used").map(([what], i) => [what, i] as const))("allows the main admin %s", async (_, i) => {
    h.role = "super_admin";
    expect((await attempts("used")[i][1]()).status).toBe(200);
  });
  it("lets staff move it between General and Official", async () => {
    expect((await one.PUT(req("PUT", "/api/templates/used", { id: "used", category: "Official" }))).status).toBe(200);
  });
});

describe("an address that only looks different", () => {
  // Firestore reads "used/" and "/used" as the document "used".
  const odd = ["used/", "/used", "used//", " used", ["used"]] as string[];
  it.each(odd.flatMap((id) => attempts("x").map(([what], i) => [what, id, i] as const)))("refuses %s with %j", async (_, id, i) => {
    const before = structuredClone(h.fs.docs.get("certificateTemplates/used"));
    expect([400, 403]).toContain((await attempts(id)[i][1]()).status);
    expect(h.fs.docs.get("certificateTemplates/used")).toEqual(before);
    expect(h.fs.writes).toEqual([]);
    expect(h.script).toBe(0);
  });
});

it.each(attempts("free").map(([what], i) => [what, i] as const))("staff keep working on other templates: %s", async (_, i) => {
  expect((await attempts("free")[i][1]()).status).toBe(200);
});

describe("the file behind a template", () => {
  // Pointing "free" at d1 and then deleting it would delete the file of the template in use.
  it.each(["driveFileId", "pdfBase64", "fileUrl", "positions", "forKind", "name.x"])("cannot be changed through an update: %s", async (field) => {
    for (const role of ["admin", "super_admin"]) {
      h.role = role;
      expect((await one.PUT(req("PUT", "/api/templates/free", { id: "free", category: "General", [field]: "d1" }))).status).toBe(400);
    }
    expect(h.fs.writes).toEqual([]);
  });
});
