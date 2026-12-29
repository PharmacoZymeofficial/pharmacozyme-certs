import { describe, it, expect, vi, beforeAll, beforeEach } from "vitest";
import { PDFDocument, PDFPage } from "pdf-lib";
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import path from "node:path";
import QRCode from "qrcode";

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

/** Left and right edge, in points, of everything drawn on the 842 pt page. */
async function edges(over: Record<string, unknown>) {
  const spy = vi.spyOn(PDFPage.prototype, "drawText");
  await render(over);
  const spans = spy.mock.calls.map(([text, o]) => [o!.x!, o!.x! + o!.font!.widthOfTextAtSize(text, o!.size!)]);
  spy.mockRestore();
  return { left: Math.min(...spans.map((s) => s[0])), right: Math.max(...spans.map((s) => s[1])), spans };
}

describe("a long name", () => {
  const recipientName = "Muhammad Abdullah Rehman Khan Yousafzai";
  const name = { x: 50, y: 40, size: 48, font: "Lato" };
  it.each([
    ["left of the middle", { x: 35 }], ["right of the middle", { x: 68 }], ["with letter spacing", { letterSpacing: 8 }],
  ])("stays on the page, %s", async (_, extra) => {
    for (const strict of [true, false]) {
      const e = await edges({ strict, recipientName, positions: positions({ name: { ...name, ...extra } }) });
      expect(e.left).toBeGreaterThanOrEqual(0);
      expect(e.right).toBeLessThanOrEqual(842);
    }
  });
  it("stops when there is no room for it", async () => {
    expect((await problem({ recipientName, positions: positions({ name: { ...name, x: 6 } }) })).message).toMatch(/name/i);
  });
});

describe("remaking by hand", () => {
  it("puts a fitted title exactly where the automatic one was", async () => {
    const over = {
      positions: positions({ customElements: [field("Program Title", { x: 30, maxWidth: 70, size: 24 })] }),
      fieldValues: { "Program Title": "Clinical Pharmacy and Patient Care: From Prescription to Practice" },
    };
    const auto = await edges({ ...over, strict: true });
    expect((await edges({ ...over, strict: false })).spans).toEqual(auto.spans);
    expect(auto.left).toBeGreaterThanOrEqual(0);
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

describe("left-aligned details and long certificate IDs", () => {
  const drawn = async (over: Record<string, unknown>) => {
    const spy = vi.spyOn(PDFPage.prototype, "drawText");
    await render(over);
    const calls = spy.mock.calls.map(([text, o]) => ({ text: text as string, x: o!.x!, size: o!.size! }));
    spy.mockRestore();
    return calls;
  };
  const date = (value: string) => ({
    positions: positions({ customElements: [field("Issue Date", { x: 10, size: 14, align: "left", maxWidth: 30 })] }),
    fieldValues: { "Issue Date": value },
  });

  it("starts short and long dates at the same left edge", async () => {
    for (const value of ["May 1, 2027", "September 24, 2026"]) {
      expect((await drawn(date(value))).find((c) => c.text === value)!.x).toBeCloseTo(84.2, 1);
    }
  });

  it("starts both lines of a long left-aligned title at the same edge", async () => {
    const title = "Clinical Pharmacy and Patient Care: From Prescription Review to Everyday Ward Practice";
    const calls = await drawn({
      positions: positions({ customElements: [field("Program Title", { x: 8, align: "left", maxWidth: 50 })] }),
      fieldValues: { "Program Title": title },
    });
    const lines = calls.filter((c) => title.includes(c.text));
    expect(lines).toHaveLength(2);
    for (const line of lines) expect(line.x).toBeCloseTo(67.36, 1);
  });

  it("shrinks a long certificate ID into its maximum width", async () => {
    const certId = "PZ-PHARMACOVIGILANCE-MODULE-03-BATCH-12-000123";
    const id = (await drawn({ certId, positions: { ...positions(), certId: { x: 84, y: 94, size: 9, maxWidth: 18 } } }))
      .find((c) => c.text === certId)!;
    expect(id.size).toBeLessThan(9);
    expect(842 * 0.84 - id.x).toBeLessThanOrEqual((842 * 0.18) / 2 + 0.01);
  });
});

describe("QR code", () => {
  it("gives every square the same whole number of dots, however small it is printed", async () => {
    const draw = vi.spyOn(PDFPage.prototype, "drawImage");
    const url = "https://cert.pharmacozyme.com/certificate?certId=PZ-2026-AB12CD34";
    await renderCertificatePdf({
      templateBytes, recipientName: "Sara Khan", certId: "PZ-2026-AB12CD34", verificationUrl: url,
      positions: { name: { x: 50, y: 40 }, certId: { x: 50, y: 90 }, qr: { x: 85, y: 80, size: 10 } },
    });
    const image = draw.mock.calls[0][0];
    draw.mockRestore();
    const squares = QRCode.create(url, {}).modules.size + 2; // one empty square on each side
    expect(image.width % squares).toBe(0);
    expect(image.width / squares).toBeGreaterThanOrEqual(8);
  });
});

describe("fixed places on a design", () => {
  const texts = async (over: Record<string, unknown>) => {
    const draw = vi.spyOn(PDFPage.prototype, "drawText");
    try { await render(over); return draw.mock.calls.map(([text, o]) => ({ text, x: o!.x!, y: o!.y!, size: o!.size!, width: o!.font!.widthOfTextAtSize(text, o!.size!) })); }
    finally { draw.mockRestore(); }
  };
  const long = "Syeda Fatima Noor Ul Ain Yousafzai Khan Durrani";

  it("keeps a long name on its line", async () => {
    const [name] = await texts({ recipientName: long, positions: positions({ name: { x: 30, y: 40, size: 48, font: "Lato", maxWidth: 40 } }) });
    expect(name.width).toBeLessThanOrEqual(842 * 0.4);
    expect(name.x).toBeGreaterThanOrEqual(842 * 0.1 - 0.01);
  });
  it("does not shrink a short name", async () => {
    const [name] = await texts({ positions: positions({ name: { x: 30, y: 40, size: 40, font: "Lato", maxWidth: 40 } }) });
    expect(name.size).toBe(40);
  });
  it("prints a one-line box on one line, smaller if needed", async () => {
    const line = { id: "wording-line", text: "Has successfully completed every single requirement of the course", x: 50, y: 60, size: 16, font: "Lato", maxWidth: 45, oneLine: true };
    const drawn = (await texts({ positions: positions({ customElements: [line] }) })).filter((t) => line.text.startsWith(t.text.slice(0, 8)));
    expect(drawn).toHaveLength(1);
    expect(drawn[0].text).toBe(line.text);
    expect(drawn[0].size).toBeLessThan(16);
    expect(drawn[0].width).toBeLessThanOrEqual(842 * 0.45);
  });
  it("puts three lines evenly around the place of one", async () => {
    const box3 = field("Module Title", { maxWidth: 20, size: 16, maxLines: 3 });
    const title = "Signal Detection, Risk Management Plans and Benefit-Risk Evaluation";
    const drawn = (await texts({ positions: positions({ customElements: [box3] }), fieldValues: { "Module Title": title } })).filter((t) => title.includes(t.text));
    expect(drawn.map((d) => d.text).join(" ")).toBe(title);
    expect(drawn).toHaveLength(3);
    expect(drawn[1].y).toBeCloseTo(595 * 0.4, 1);
    expect(drawn[0].y - drawn[1].y).toBeCloseTo(drawn[0].size * 1.2, 1);
    expect(drawn[1].y - drawn[2].y).toBeCloseTo(drawn[0].size * 1.2, 1);
  });
  it("stops when a one-line box would need two lines", async () => {
    const line = { id: "wording-line", text: "word ".repeat(17).trim(), x: 50, y: 60, size: 16, font: "Lato", maxWidth: 30, oneLine: true };
    expect((await problem({ positions: positions({ customElements: [line] }) })).message).toContain("too long");
  });
});
