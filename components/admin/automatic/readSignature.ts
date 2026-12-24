import { MAX_SIGNATURE_BYTES, cleanSignature, looksBlurry } from "@/lib/auto/cleanSignature";

export type ReadSignature =
  | { ok: true; base64: string; blurry: boolean }
  | { ok: false; reason: string };

const LONGEST_PHOTO = 2400; // plenty for a signature, and quick on a phone
const LARGEST = { width: 900, height: 600 }; // well over print quality in the signature box

const canvasOf = (width: number, height: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("no canvas");
  ctx.imageSmoothingQuality = "high";
  return { canvas, ctx };
};

/** Cleans the chosen photo in the browser. Only the cleaned signature is ever sent anywhere. */
export async function readSignature(file: File): Promise<ReadSignature> {
  try {
    const photo = await createImageBitmap(file);
    const shrink = Math.min(1, LONGEST_PHOTO / Math.max(photo.width, photo.height));
    const { canvas, ctx } = canvasOf(photo.width * shrink, photo.height * shrink);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();

    const cleaned = cleanSignature(ctx.getImageData(0, 0, canvas.width, canvas.height));
    if (!cleaned.ok) return cleaned;
    const { data, width, height } = cleaned.picture;
    const full = canvasOf(width, height);
    full.ctx.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);

    let scale = Math.min(1, LARGEST.width / width, LARGEST.height / height);
    for (let tries = 0; tries < 8; tries++, scale *= 0.75) {
      const out = canvasOf(width * scale, height * scale);
      out.ctx.drawImage(full.canvas, 0, 0, out.canvas.width, out.canvas.height);
      const base64 = out.canvas.toDataURL("image/png").split(",")[1];
      if (base64.length * 0.75 <= MAX_SIGNATURE_BYTES) {
        return { ok: true, base64, blurry: looksBlurry(out.canvas.width, out.canvas.height) };
      }
    }
    return { ok: false, reason: "The signature is too big. Try another photo." };
  } catch {
    return { ok: false, reason: "This picture could not be opened. Use a PNG or JPG photo." };
  }
}
