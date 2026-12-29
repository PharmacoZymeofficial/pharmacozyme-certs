type WidthAt = (line: string, size: number) => number;

/** The words in this many lines, with the widest line as narrow as possible. */
function balance(words: string[], count: number, width: (line: string) => number): { lines: string[]; widest: number } {
  if (count === 1) {
    const line = words.join(" ");
    return { lines: [line], widest: width(line) };
  }
  let best = { lines: [] as string[], widest: Infinity };
  for (let i = 1; i <= words.length - count + 1; i++) {
    const head = words.slice(0, i).join(" ");
    const rest = balance(words.slice(i), count - 1, width);
    const widest = Math.max(width(head), rest.widest);
    if (widest < best.widest) best = { lines: [head, ...rest.lines], widest };
  }
  return best;
}

/**
 * Fits text into a width: a little smaller on one line, then two balanced
 * lines, then smaller again. With maxLines 3, a third line when that prints
 * larger; with maxLines 1 it only gets smaller. null when it still does not fit at a readable size.
 */
export function fitText(
  text: string,
  widthAt: WidthAt,
  { maxWidth, size, maxLines = 2 }: { maxWidth: number; size: number; maxLines?: number }
): { lines: string[]; size: number } | null {
  const smallest = Math.max(7, size / 2);

  for (let s = size; s >= (maxLines === 1 ? smallest : Math.max(size * 0.7, smallest)); s--) {
    if (widthAt(text, s) <= maxWidth) return { lines: [text], size: s };
  }

  const words = text.split(" ");
  // Trying every split of three lines takes the square of the words, so only for a normal title.
  const most = Math.min(maxLines, words.length > 60 ? 2 : 3);
  let best: { lines: string[]; size: number } | null = null;
  for (let count = 2; count <= Math.min(most, words.length); count++) {
    const { lines } = balance(words, count, (l) => widthAt(l, size));
    for (let s = size; s >= smallest && s > (best?.size ?? 0); s--) {
      if (lines.every((l) => widthAt(l, s) <= maxWidth)) { best = { lines, size: s }; break; }
    }
  }
  return best;
}
