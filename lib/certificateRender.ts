import { PDFDocument, StandardFonts, rgb, PDFFont, PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import { loadFontBytes } from "@/lib/fonts.server";
import { buildCertificateUrl } from "@/lib/urls";
import { lookupBoundValue } from "@/lib/sheetSchema";
import { fitText } from "@/lib/fitText";

export interface RenderCustomElement {
  id: string;
  text: string;
  x: number;
  y: number;
  size?: number;
  color?: string;
  font?: string;
  bg?: string;
  bgPadding?: number;
  letterSpacing?: number;
  /** When set, the printed text comes from fieldValues[sourceField] instead of the literal `text`. */
  sourceField?: string;
  /** Percent of the page width. Longer text shrinks, then wraps to two lines. */
  maxWidth?: number;
  /** "left": x is the left edge, so short and long values start at the same place. */
  align?: "left";
  /** There is no room for a second line: longer text only shrinks. */
  oneLine?: boolean;
  /** Lines the text may use; 2 when not set. */
  maxLines?: number;
}

export interface RenderPositions {
  /** maxWidth (percent of the page width): how long the line under the name is. */
  name: { x: number; y: number; size?: number; color?: string; font?: string; bg?: string; bgPadding?: number; letterSpacing?: number; maxWidth?: number };
  /** maxWidth (percent of the page width): a longer ID is printed smaller to fit. */
  certId: { x: number; y: number; size?: number; color?: string; font?: string; bg?: string; bgPadding?: number; letterSpacing?: number; maxWidth?: number };
  qr: { x: number; y: number; size?: number; darkColor?: string; lightColor?: string; transparentBg?: boolean };
  customElements?: RenderCustomElement[];
  /** Box for the signer's signature: percent of the page, x/y = centre. */
  signature?: { x: number; y: number; width: number; height: number };
}

export interface RenderCertificateParams {
  templateBytes: ArrayBuffer;
  positions?: RenderPositions;
  recipientName: string;
  certId: string;
  verificationUrl: string;
  qrDarkColor?: string;
  qrLightColor?: string;
  /** Per-participant values for custom elements bound via sourceField (e.g. { Designation: "Volunteer" }). */
  fieldValues?: Record<string, string>;
  /** PNG drawn inside positions.signature. */
  signaturePng?: Uint8Array;
  /**
   * For certificates no person looks at before they go out: anything that would
   * print wrong (missing detail, wrong font, text too long) throws RenderProblem.
   */
  strict?: boolean;
  /** Bound details that may be empty in strict mode. */
  optionalFields?: readonly string[];
}

/** Why a certificate was not made, in plain words. `retry`: worth trying again by itself. */
export class RenderProblem extends Error {
  constructor(message: string, readonly retry = false) {
    super(message);
    this.name = "RenderProblem";
  }
}

/** Width a bound box gets in strict mode when the template sets none. */
const DEFAULT_MAX_WIDTH = 90;

function assertPrintable(font: PDFFont, text: string, what: string) {
  const known = new Set(font.getCharacterSet());
  const bad = [...text].filter((ch) => !known.has(ch.codePointAt(0)!));
  if (bad.length > 0) throw new RenderProblem(`The template's font cannot print the ${what}.`);
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (result) {
    return { r: parseInt(result[1], 16) / 255, g: parseInt(result[2], 16) / 255, b: parseInt(result[3], 16) / 255 };
  }
  return { r: 0.1, g: 0.26, b: 0.2 };
}

function resolvePositions(width: number, height: number, positions?: RenderPositions) {
  if (!positions) {
    const qrSize = Math.min(width, height) * 0.12;
    return {
      namePos: { x: width / 2, y: height * 0.55, size: 48, color: { r: 0.1, g: 0.26, b: 0.2 }, font: null as string | null, bg: null as string | null, bgPadding: 6, letterSpacing: 0 },
      certIdPos: { x: width / 2, y: height * 0.38, size: 12, color: { r: 0.2, g: 0.2, b: 0.2 }, font: null as string | null, bg: null as string | null, bgPadding: 4, letterSpacing: 0 },
      qrPos: { x: width - qrSize - 60, y: height * 0.42, width: qrSize, height: qrSize, darkColor: "#000000", lightColor: "#ffffff" },
      customElements: [] as Array<RenderCustomElement & { px: number; py: number; rgbColor: { r: number; g: number; b: number } }>,
    };
  }
  const qrSizeValue = positions.qr.size || 12;
  const qrDimension = (Math.min(width, height) * qrSizeValue) / 100;
  return {
    namePos: {
      x: (width * positions.name.x) / 100,
      y: height - (height * positions.name.y) / 100,
      size: positions.name.size || 48,
      color: hexToRgb(positions.name.color || "#1b4332"),
      font: positions.name.font || null,
      bg: positions.name.bg || null,
      bgPadding: positions.name.bgPadding ?? 6,
      letterSpacing: positions.name.letterSpacing || 0,
    },
    certIdPos: {
      x: (width * positions.certId.x) / 100,
      y: height - (height * positions.certId.y) / 100,
      size: positions.certId.size || 12,
      color: hexToRgb(positions.certId.color || "#333333"),
      font: positions.certId.font || null,
      bg: positions.certId.bg || null,
      bgPadding: positions.certId.bgPadding ?? 4,
      letterSpacing: positions.certId.letterSpacing || 0,
    },
    qrPos: {
      x: (width * positions.qr.x) / 100,
      y: height - (height * positions.qr.y) / 100,
      width: qrDimension,
      height: qrDimension,
      darkColor: positions.qr.darkColor || "#000000",
      lightColor: positions.qr.transparentBg ? "#00000000" : (positions.qr.lightColor || "#ffffff"),
    },
    customElements: (positions.customElements || []).map((el) => ({
      ...el,
      px: (width * el.x) / 100,
      py: height - (height * el.y) / 100,
      rgbColor: hexToRgb(el.color || "#333333"),
    })),
  };
}

/** Draws text with optional letter spacing and an optional background box behind it, centered on (x, y). */
function drawCenteredText(page: PDFPage, text: string, opts: {
  x: number; y: number; size: number; font: PDFFont; color: { r: number; g: number; b: number };
  letterSpacing?: number; bg?: string | null; bgPadding?: number; align?: "left";
}) {
  const { x, y, size, font, color, bg, bgPadding = 6 } = opts;
  const letterSpacing = opts.letterSpacing || 0;

  const baseWidth = font.widthOfTextAtSize(text, size);
  const totalWidth = letterSpacing ? baseWidth + letterSpacing * Math.max(0, text.length - 1) : baseWidth;
  const startX = opts.align === "left" ? x : x - totalWidth / 2;

  if (bg) {
    const bgColor = hexToRgb(bg);
    const ascent = size * 0.75;
    const descent = size * 0.25;
    page.drawRectangle({
      x: startX - bgPadding,
      y: y - descent - bgPadding,
      width: totalWidth + bgPadding * 2,
      height: ascent + descent + bgPadding * 2,
      color: rgb(bgColor.r, bgColor.g, bgColor.b),
    });
  }

  if (!letterSpacing) {
    page.drawText(text, { x: startX, y, size, font, color: rgb(color.r, color.g, color.b) });
    return;
  }

  let cursorX = startX;
  for (const ch of text) {
    page.drawText(ch, { x: cursorX, y, size, font, color: rgb(color.r, color.g, color.b) });
    cursorX += font.widthOfTextAtSize(ch, size) + letterSpacing;
  }
}

export async function renderCertificatePdf(params: RenderCertificateParams): Promise<Uint8Array> {
  const { templateBytes, positions, recipientName, certId, verificationUrl, qrDarkColor, qrLightColor, fieldValues, signaturePng, strict = false, optionalFields = [] } = params;

  const pdfDoc = await PDFDocument.load(templateBytes);
  pdfDoc.registerFontkit(fontkit);
  const page = pdfDoc.getPage(0);
  const { width, height } = page.getSize();

  const pos = resolvePositions(width, height, positions);

  const customEls = pos.customElements;
  const uniqueCustomFonts = [...new Set(customEls.map((el) => el.font).filter(Boolean))] as string[];
  const [nameFontBytes, certIdFontBytes, ...customFontBytesArr] = await Promise.all([
    pos.namePos.font ? loadFontBytes(pos.namePos.font) : Promise.resolve(null),
    pos.certIdPos.font ? loadFontBytes(pos.certIdPos.font) : Promise.resolve(null),
    ...uniqueCustomFonts.map((f) => loadFontBytes(f)),
  ]);
  const customFontMap = new Map<string, Uint8Array | null>();
  uniqueCustomFonts.forEach((f, i) => customFontMap.set(f, customFontBytesArr[i] ?? null));

  if (strict) {
    const wanted = [[pos.namePos.font, nameFontBytes], [pos.certIdPos.font, certIdFontBytes], ...customFontMap] as [string | null, Uint8Array | null][];
    const lost = wanted.find(([font, bytes]) => font && !bytes);
    if (lost) throw new RenderProblem(`The font ${lost[0]} did not load.`, true);
  }

  let nameFont: PDFFont, certIdFont: PDFFont;
  try {
    nameFont = nameFontBytes ? await pdfDoc.embedFont(nameFontBytes, { subset: true }) : await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  } catch (e) {
    if (strict) throw new RenderProblem("The font for the name did not load.", true);
    console.error("[certificateRender] Name font embed failed:", e);
    nameFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  }
  try {
    certIdFont = certIdFontBytes ? await pdfDoc.embedFont(certIdFontBytes, { subset: true }) : await pdfDoc.embedFont(StandardFonts.Helvetica);
  } catch (e) {
    if (strict) throw new RenderProblem("The font for the certificate ID did not load.", true);
    console.error("[certificateRender] CertId font embed failed:", e);
    certIdFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
  }

  // Name — proactively scale for word count, then hard overflow guard
  const nameMargin = 20;
  const nameWordCount = recipientName.trim().split(/\s+/).length;
  const wordCountFactor = nameWordCount <= 2 ? 1.0 : nameWordCount === 3 ? 0.82 : 0.70;
  let nameFontSize = Math.max(8, Math.floor(pos.namePos.size * wordCountFactor));
  // The name is centred on x, so near an edge there is less room than the page is wide.
  const maxNameWidth = Math.min(
    2 * (Math.min(pos.namePos.x, width - pos.namePos.x) - nameMargin),
    (width * (positions?.name.maxWidth ?? 100)) / 100,
  );
  const nameSpacing = pos.namePos.letterSpacing * Math.max(0, recipientName.length - 1);
  const nameWidthAt = (size: number) => nameFont.widthOfTextAtSize(recipientName, size) + nameSpacing;
  let nameTextWidth = nameWidthAt(nameFontSize);
  if (nameTextWidth > maxNameWidth) {
    nameFontSize = Math.max(8, Math.floor(nameFontSize * (maxNameWidth / nameTextWidth)));
    nameTextWidth = nameWidthAt(nameFontSize);
    while (nameTextWidth > maxNameWidth && nameFontSize > 8) {
      nameFontSize -= 1;
      nameTextWidth = nameWidthAt(nameFontSize);
    }
  }
  if (strict) {
    assertPrintable(nameFont, recipientName, "student's name");
    assertPrintable(certIdFont, certId, "certificate ID");
    if (nameTextWidth > maxNameWidth) throw new RenderProblem("The student's name is too long for the template.");
  }
  drawCenteredText(page, recipientName, {
    x: pos.namePos.x, y: pos.namePos.y, size: nameFontSize, font: nameFont, color: pos.namePos.color,
    letterSpacing: pos.namePos.letterSpacing, bg: pos.namePos.bg, bgPadding: pos.namePos.bgPadding,
  });

  // Certificate ID
  let certIdSize = pos.certIdPos.size;
  const certIdRoom = positions?.certId.maxWidth ? (width * positions.certId.maxWidth) / 100 : 0;
  const certIdWidthAt = (size: number) =>
    certIdFont.widthOfTextAtSize(certId, size) + pos.certIdPos.letterSpacing * Math.max(0, certId.length - 1);
  while (certIdRoom && certIdSize > 5 && certIdWidthAt(certIdSize) > certIdRoom) certIdSize -= 0.5;
  if (strict && certIdRoom && certIdWidthAt(certIdSize) > certIdRoom) {
    throw new RenderProblem("The certificate ID is too long for the template.");
  }
  drawCenteredText(page, certId, {
    x: pos.certIdPos.x, y: pos.certIdPos.y, size: certIdSize, font: certIdFont, color: pos.certIdPos.color,
    letterSpacing: pos.certIdPos.letterSpacing, bg: pos.certIdPos.bg, bgPadding: pos.certIdPos.bgPadding,
  });

  // QR code
  const qrUrl = verificationUrl || buildCertificateUrl(certId);
  const qrSize = pos.qrPos.width;
  const qrX = pos.qrPos.x - qrSize / 2;
  const qrY = pos.qrPos.y - qrSize / 2;
  try {
    const qrDataUrl = await QRCode.toDataURL(qrUrl, {
      // Whole dots per square: sized to the page instead, squares come out uneven and scan badly.
      scale: 10,
      margin: 1,
      color: { dark: qrDarkColor || pos.qrPos.darkColor || "#000000", light: qrLightColor || pos.qrPos.lightColor || "#ffffff" },
    });
    const qrImageBytes = await fetch(qrDataUrl).then((r) => r.arrayBuffer());
    const qrImage = await pdfDoc.embedPng(qrImageBytes);
    page.drawImage(qrImage, { x: qrX, y: qrY, width: qrSize, height: qrSize });
  } catch (qrErr) {
    if (strict) throw new RenderProblem("The QR code could not be made.", true);
    console.error("[certificateRender] QR error:", qrErr);
    page.drawRectangle({ x: qrX, y: qrY, width: qrSize, height: qrSize, borderColor: rgb(0, 0, 0), borderWidth: 1 });
  }

  // Signature
  if (positions?.signature) {
    if (signaturePng) {
      const box = positions.signature;
      const img = await pdfDoc.embedPng(signaturePng);
      const fit = img.scaleToFit((width * box.width) / 100, (height * box.height) / 100);
      page.drawImage(img, {
        x: (width * box.x) / 100 - fit.width / 2,
        y: height - (height * box.y) / 100 - fit.height / 2,
        width: fit.width,
        height: fit.height,
      });
    } else if (strict) {
      throw new RenderProblem("The signature is missing.");
    }
  }

  // Custom text elements — either literal static text, or bound to a per-participant field
  for (const cel of customEls) {
    try {
      const fontBytes = cel.font ? customFontMap.get(cel.font) ?? null : null;
      let font: PDFFont;
      try {
        font = fontBytes ? await pdfDoc.embedFont(fontBytes, { subset: true }) : await pdfDoc.embedFont(StandardFonts.Helvetica);
      } catch {
        if (strict) throw new RenderProblem(`The font ${cel.font} did not load.`, true);
        font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      }
      const text = cel.sourceField ? lookupBoundValue(fieldValues, cel.sourceField) : cel.text;
      const what = cel.sourceField?.trim() || cel.text;
      if (!text) {
        const optional = optionalFields.some((f) => f.toLowerCase() === cel.sourceField?.trim().toLowerCase());
        if (strict && cel.sourceField && !optional) throw new RenderProblem(`"${what}" is missing.`);
        continue; // nothing to draw — don't print an empty box for a missing bound value
      }
      if (strict) assertPrintable(font, text, `"${what}"`);

      const size = cel.size || 18;
      const spacing = cel.letterSpacing || 0;
      let maxWidth = cel.maxWidth;
      if (cel.sourceField && (strict || maxWidth !== undefined)) {
        // Text is centred on x, so a box near an edge has less room than its width says.
        const room = cel.align === "left" ? 100 - cel.x : 2 * Math.min(cel.x, 100 - cel.x);
        maxWidth = Math.min(maxWidth ?? DEFAULT_MAX_WIDTH, room);
      }
      let fitted: { lines: string[]; size: number } | null = { lines: [text], size };
      if (maxWidth !== undefined) {
        fitted = fitText(text, (line, at) => font.widthOfTextAtSize(line, at) + spacing * Math.max(0, line.length - 1), {
          maxWidth: (width * maxWidth) / 100, size, maxLines: cel.oneLine ? 1 : cel.maxLines,
        });
        if (!fitted) {
          if (strict) throw new RenderProblem(`"${what}" is too long for its place on the template.`);
          fitted = { lines: [text], size };
        }
      }
      const { lines, size: at } = fitted;
      lines.forEach((line, i) => {
        drawCenteredText(page, line, {
          x: cel.px, y: cel.py + at * 1.2 * ((lines.length - 1) / 2 - i), size: at, font, color: cel.rgbColor,
          letterSpacing: spacing, bg: cel.bg, bgPadding: cel.bgPadding, align: cel.align,
        });
      });
    } catch (e) {
      if (strict) throw e; // otherwise skip a broken custom element
    }
  }

  return pdfDoc.save();
}
