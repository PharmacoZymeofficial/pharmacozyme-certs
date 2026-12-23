import { describe, it, expect, vi, beforeEach } from "vitest";
import type { NextRequest } from "next/server";
import { fakeFirestore } from "./helpers/fakeFirestore";
import { boundValues, lookupBoundValue } from "@/lib/sheetSchema";
import { fixedTemplateFor } from "@/lib/auto/kinds";
import { readSettings } from "@/lib/auto/settings";

const h = vi.hoisted(() => ({ fs: null as unknown as ReturnType<typeof import("./helpers/fakeFirestore").fakeFirestore>, drawn: [] as Record<string, unknown>[] }));
vi.mock("@/lib/firebase.admin", () => ({ getAdminDb: () => h.fs.db }));
vi.mock("@/lib/requireAdmin", () => ({ requireAdmin: async () => ({ ok: true }) }));
vi.mock("@/lib/templateBytes", () => ({ fetchTemplatePdf: async () => Buffer.from("%PDF") }));
vi.mock("@/lib/certificateRender", () => ({ renderCertificatePdf: async (p: Record<string, unknown>) => { h.drawn.push(p); return new Uint8Array([1]); } }));

import { POST } from "@/app/api/certificates/render/route";

const render = (extra: object) =>
  POST(new Request("http://x/api", { method: "POST", body: JSON.stringify({ templateId: "t1", recipientName: "A", certId: "C1", ...extra }) }) as unknown as NextRequest);

beforeEach(() => {
  h.drawn = [];
  h.fs = fakeFirestore({
    "certificateTemplates/t1": { positions: {} },
    "certSigners/s1": { name: "Dr Ali", title: "", pngBase64: Buffer.from([1, 2, 3]).toString("base64"), hidden: true },
  });
});

describe("remaking an automatic certificate by hand", () => {
  it("prints the signer's signature, even when the mentor was removed since", async () => {
    expect((await render({ signerId: "s1" })).status).toBe(200);
    expect([...(h.drawn[0].signaturePng as Uint8Array)]).toEqual([1, 2, 3]);
  });
  it("still works without a signer, or with an unknown one", async () => {
    await render({});
    await render({ signerId: "nobody" });
    await render({ signerId: "a/b" });
    expect(h.drawn.map((d) => d.signaturePng)).toEqual([undefined, undefined, undefined]);
  });
  it("keeps the automatic details after a Sheet sync emptied the custom ones", () => {
    const p = { customFields: {}, autoFields: { "Module Title": "Signals" } };
    expect(lookupBoundValue(boundValues(p), "module title ")).toBe("Signals");
    expect(boundValues({})).toEqual({});
  });
});

describe("the template chosen beforehand", () => {
  const s = readSettings({ slots: { workshop: "t1" }, bySubCategory: { Ambassadors: "t2" } });
  it("is the one for the kind, else the one for the program type", () => {
    expect(fixedTemplateFor(s, { autoKind: "workshop", subCategory: "Ambassadors" })).toBe("t1");
    expect(fixedTemplateFor(s, { subCategory: "Ambassadors" })).toBe("t2");
    expect(fixedTemplateFor(s, { subCategory: "Courses" })).toBeNull();
    expect(fixedTemplateFor(s, { autoKind: "master" })).toBeNull();
  });
});
