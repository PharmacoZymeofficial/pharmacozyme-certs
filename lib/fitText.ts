/**
 * Fits text into a width: a little smaller on one line, then two balanced
 * lines, then smaller again. null when it still does not fit at a readable size.
 */
export function fitText(
  text: string,
  widthAt: (line: string, size: number) => number,
  { maxWidth, size }: { maxWidth: number; size: number }
): { lines: string[]; size: number } | null {
  const smallest = Math.max(7, size / 2);

  for (let s = size; s >= Math.max(size * 0.7, smallest); s--) {
    if (widthAt(text, s) <= maxWidth) return { lines: [text], size: s };
  }

  const words = text.split(" ");
  if (words.length < 2) return null;
  let lines: string[] = [];
  let widest = Infinity;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const w = Math.max(...pair.map((l) => widthAt(l, size)));
    if (w < widest) { widest = w; lines = pair; }
  }
  for (let s = size; s >= smallest; s--) {
    if (lines.every((l) => widthAt(l, s) <= maxWidth)) return { lines, size: s };
  }
  return null;
}
