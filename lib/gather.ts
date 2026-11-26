/**
 * Run `run` over `items` in parallel batches of `concurrency`, keeping results in
 * item order. Stops starting new batches once `stopAt` results are in. A job that
 * throws counts as no results, so one bad database can't fail a whole search.
 */
export async function gatherAcross<T, R>(
  items: T[],
  run: (item: T) => Promise<R[]>,
  opts: { concurrency: number; stopAt: number }
): Promise<R[]> {
  const out: R[] = [];
  const size = Math.max(1, opts.concurrency);
  for (let i = 0; i < items.length && out.length < opts.stopAt; i += size) {
    const batch = await Promise.all(
      items.slice(i, i + size).map((item) => run(item).catch(() => [] as R[]))
    );
    for (const rows of batch) out.push(...rows);
  }
  return out;
}
