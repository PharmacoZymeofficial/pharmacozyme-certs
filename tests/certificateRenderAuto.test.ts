import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { PDFDocument } from "pdf-lib";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import path from "node:path";

const h = vi.hoisted(() => ({ font: null as Uint8Array | null }));
vi.mock("@/lib/fonts.server", () => ({ loadFontBytes: async () => h.font }));

import { renderCertificatePdf, RenderProblem, type RenderPositions } from "@/lib/certificateRender";

const lato = new Uint8Array(readFileSync(path.resolve(import.meta.dirname, "../public/fonts/Lato.ttf")));
let templateBytes: ArrayBuffer;
let png: Uint8Array;

function crc(buf: Buffer): number {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function makePng(w: number, height: number): Uint8Array {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const out = Buffer.alloc(8 + body.length);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), 4 + body.length);
    return out;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * height, 0x55);
  for (let y = 0; y < height; y++) raw[y * (w * 4 + 1)] = 0;
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]));
}

beforeAll(async () => {
  const doc = await PDFDocument.create();
  doc.addPage([842, 595]);
  const bytes = await doc.save();
  templateBytes = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  png = makePng(20, 8);
});
beforeEach(() => { h.font = lato; });

const positions = (extra: Partial<RenderPositions> = {}): RenderPositions => ({
  name: { x: 50, y: 40, size: 40, font: "Lato" }, certId: { x: 50, y: 90, size: 10 }, qr: { x: 85, y: 80, size: 12 }, ...extra,
});
const field = (sourceField: string, extra = {}) => ({ id: sourceField, text: "sample", x: 50, y: 60, size: 20, font: "Lato", sourceField, ...extra });
const render = (over: Record<string, unknown> = {}) => renderCertificatePdf({
  templateBytes, positions: positions(), recipientName: "Sara Khan", certId: "PZ-2026-ABCD1234",
  verificationUrl: "https://cert.pharmacozyme.com/certificate?certId=PZ-2026-ABCD1234", strict: true, ...over,
});
const problem = async (over: Record<string, unknown>): Promise<RenderProblem> => {
  try { await render(over); } catch (e) { expect(e).toBeInstanceOf(RenderProblem); return e as RenderProblem; }
  throw new Error("expected a RenderProblem");
};

describe("strict rendering (automatic certificates)", () => {
  it("makes a normal certificate", async () => {
    const out = await render({
      positions: positions({ customElements: [field("Module Title", { maxWidth: 60 })] }),
      fieldValues: { "Module Title": "Signal Detection" },
    });
    expect((await PDFDocument.load(out)).getPageCount()).toBe(1);
  });

  it("stops when a detail is missing, and names it", async () => {
    const e = await problem({ positions: positions({ customElements: [field("Module Title")] }), fieldValues: {} });
    expect(e.message).toContain("Module Title");
    expect(e.retry).toBe(false);
  });

  it("allows an optional detail to be empty", async () => {
    await expect(render({
      positions: positions({ customElements: [field("Quiz Place")] }), fieldValues: { "Quiz Place": "" }, optionalFields: ["Quiz Place"],
    })).resolves.toBeInstanceOf(Uint8Array);
  });

  it("stops when the font cannot print the name", async () => {
    const e = await problem({ recipientName: "سارہ خان" });
    expect(e.message).toMatch(/name/i);
    expect(e.retry).toBe(false);
  });

  it("stops when the font cannot print a detail", async () => {
    const e = await problem({ positions: positions({ customElements: [field("Module Title")] }), fieldValues: { "Module Title": "Pharma 💊" } });
    expect(e.message).toContain("Module Title");
  });

  it("asks for another try when the font did not load, instead of using another font", async () => {
    h.font = null;
    expect((await problem({})).retry).toBe(true);
  });

  it("needs the signature when the template has a place for it", async () => {
    const withBox = positions({ signature: { x: 20, y: 80, width: 20, height: 10 } });
    const e = await problem({ positions: withBox });
    expect(e.message).toMatch(/signature/i);
    expect(e.retry).toBe(false);
    const bare = await render();
    const signed = await render({ positions: withBox, signaturePng: png });
    expect(signed.length).toBeGreaterThan(bare.length);
  });

  it("stops when a title cannot fit its box", async () => {
    const e = await problem({
      positions: positions({ customElements: [field("Program Title", { maxWidth: 40 })] }),
      fieldValues: { "Program Title": "Pharmacovigilance and drug safety ".repeat(6).trim() },
    });
    expect(e.message).toContain("Program Title");
    expect(e.retry).toBe(false);
  });
});

describe("text near the edge of the page", () => {
  it("never runs off the page, even when the template sets no width", async () => {
    const nearEdge = positions({ customElements: [field("Program Title", { x: 5 })] });
    const e = await problem({ positions: nearEdge, fieldValues: { "Program Title": "Pharmacovigilance and drug safety masterclass" } });
    expect(e.message).toContain("Program Title");
  });
});

describe("rendering by hand stays as it was", () => {
  it("does not stop on missing details, signature or font", async () => {
    h.font = null;
    await expect(render({
      strict: false, positions: positions({ customElements: [field("Module Title")], signature: { x: 20, y: 80, width: 20, height: 10 } }), fieldValues: {},
    })).resolves.toBeInstanceOf(Uint8Array);
  });
});
