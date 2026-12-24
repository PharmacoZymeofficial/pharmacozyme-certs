/**
 * Turns a photo of a signature on paper into ink on nothing. Pure pixel work,
 * safe in the browser: the photo itself never has to leave the admin's computer.
 */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

/** What the server stores at most. */
export const MAX_SIGNATURE_BYTES = 300 * 1024;

// How much darker than the paper (0 to 1) something must be.
const PAPER = 0.15; // below: paper, grain, soft shadow
const SOLID = 0.45; // above: ink
const SEEN = 40; // alpha from which a pixel counts as ink when cropping
const NO_INK = "No signature was found in this picture. Use dark ink on white paper.";
const TOO_DARK = "This picture is too dark to find the signature. Take it again in good light, with only white paper behind it.";

/** Printed size of the signature box is about 1.4 x 0.66 inch; under 150 dots per inch looks soft. */
export const looksBlurry = (width: number, height: number) => width < 210 && height < 100;

export function cleanSignature(photo: Pixels): { ok: true; picture: Pixels } | { ok: false; reason: string } {
  const count = photo.width * photo.height;
  let clear = 0;
  for (let i = 3; i < photo.data.length; i += 4) if (photo.data[i] < 10) clear++;
  const seeThrough = clear > count * 0.05;

  const inked = seeThrough ? { ...photo, data: photo.data.slice() } : removePaper(photo);
  const total = dropSpecks(inked);
  if (total < Math.max(4, count * 0.0001)) return { ok: false, reason: NO_INK };
  if (!seeThrough && total > count * 0.35) return { ok: false, reason: TOO_DARK };
  return { ok: true, picture: crop(inked) };
}

function removePaper(photo: Pixels): Pixels {
  const { data, width, height } = photo;
  const paper = paperColour(photo);
  const out = new Uint8ClampedArray(data.length);
  const bg = [0, 0, 0];
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i += 4) {
      paper(x, y, bg);
      let drop = 0;
      for (let c = 0; c < 3; c++) drop = Math.max(drop, 1 - data[i + c] / Math.max(1, bg[c]));
      const a = Math.min(1, Math.max(0, (drop - PAPER) / (SOLID - PAPER)));
      if (a === 0) continue;
      // Take the paper back out of half-covered edge pixels, or they print as a pale halo.
      for (let c = 0; c < 3; c++) out[i + c] = (data[i + c] - (1 - a) * bg[c]) / a;
      out[i + 3] = a * 255;
    }
  }
  return { data: out, width, height };
}

/** The paper's colour at any point, so a shadow or uneven light does not count as ink. */
function paperColour({ data, width, height }: Pixels): (x: number, y: number, into: number[]) => void {
  const size = Math.max(8, Math.round(Math.max(width, height) / 24));
  const cols = Math.ceil(width / size);
  const rows = Math.ceil(height / size);
  const bright = new Float32Array(cols * rows * 3);
  const seen = new Uint32Array(256);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) for (let c = 0; c < 3; c++) {
    seen.fill(0);
    let n = 0;
    for (let y = r * size; y < Math.min(height, (r + 1) * size); y++) {
      for (let x = q * size; x < Math.min(width, (q + 1) * size); x++) { seen[data[(y * width + x) * 4 + c]]++; n++; }
    }
    // The 80th percentile: brighter than any ink in the block, not fooled by one shiny pixel.
    let v = 255;
    for (let above = seen[255]; above < n * 0.2 && v > 0; above += seen[v]) v--;
    bright[(r * cols + q) * 3 + c] = v;
  }
  // A block full of ink borrows from its brightest neighbour.
  const map = new Float32Array(bright.length);
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) for (let c = 0; c < 3; c++) {
    let v = 0;
    for (let y = Math.max(0, r - 1); y <= Math.min(rows - 1, r + 1); y++) {
      for (let x = Math.max(0, q - 1); x <= Math.min(cols - 1, q + 1); x++) v = Math.max(v, bright[(y * cols + x) * 3 + c]);
    }
    map[(r * cols + q) * 3 + c] = v;
  }
  return (x, y, into) => {
    const fx = Math.min(cols - 1, Math.max(0, (x + 0.5) / size - 0.5));
    const fy = Math.min(rows - 1, Math.max(0, (y + 0.5) / size - 0.5));
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const x1 = Math.min(cols - 1, x0 + 1), y1 = Math.min(rows - 1, y0 + 1);
    const tx = fx - x0, ty = fy - y0;
    for (let c = 0; c < 3; c++) {
      const top = map[(y0 * cols + x0) * 3 + c] * (1 - tx) + map[(y0 * cols + x1) * 3 + c] * tx;
      const low = map[(y1 * cols + x0) * 3 + c] * (1 - tx) + map[(y1 * cols + x1) * 3 + c] * tx;
      into[c] = top * (1 - ty) + low * ty;
    }
  };
}

/** Clears connected spots under 0.2% of all ink (dust, not the dot of an i). Returns the ink left, in pixels. */
function dropSpecks({ data, width, height }: Pixels): number {
  const count = width * height;
  const spot = new Int32Array(count); // 0 = not visited, else the spot's number
  const sizes = [0];
  const stack: number[] = [];
  for (let start = 0; start < count; start++) {
    if (spot[start] || data[start * 4 + 3] < SEEN) continue;
    const id = sizes.length;
    let n = 0;
    spot[start] = id;
    stack.push(start);
    while (stack.length) {
      const p = stack.pop()!;
      n++;
      const x = p % width;
      const y = (p - x) / width;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(height - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(width - 1, x + 1); nx++) {
          const q = ny * width + nx;
          if (!spot[q] && data[q * 4 + 3] >= SEEN) { spot[q] = id; stack.push(q); }
        }
      }
    }
    sizes.push(n);
  }
  const all = sizes.reduce((a, b) => a + b, 0);
  const least = Math.max(3, all * 0.002);
  let left = 0;
  for (let p = 0; p < count; p++) {
    if (!spot[p]) continue;
    if (sizes[spot[p]] < least) data[p * 4 + 3] = 0;
    else left++;
  }
  return left;
}

/** Cuts to the ink with a thin clear edge, adding the edge when the ink touches the side. */
function crop({ data, width, height }: Pixels): Pixels {
  let left = width, top = height, right = -1, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] < SEEN) continue;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  const edge = 4;
  const w = right - left + 1 + edge * 2;
  const h = bottom - top + 1 + edge * 2;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = left - edge + x, sy = top - edge + y;
    if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
    const from = (sy * width + sx) * 4;
    out.set(data.subarray(from, from + 4), (y * w + x) * 4);
  }
  return { data: out, width: w, height: h };
}
