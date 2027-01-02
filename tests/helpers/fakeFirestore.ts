/** A tiny in-memory stand-in for the Admin SDK's Firestore: only what the app uses. */
type Data = Record<string, unknown>;
const copy = <T,>(v: T): T => structuredClone(v);

export function fakeFirestore(seed: Record<string, Data> = {}) {
  const docs = new Map<string, Data>(Object.entries(copy(seed)));
  const writes: string[] = [];
  let reads = 0;
  let auto = 0;

  const snap = (path: string) => {
    reads++;
    const d = docs.get(path);
    return { id: path.split("/").pop()!, exists: d !== undefined, data: () => (d === undefined ? undefined : copy(d)), ref: doc(path) };
  };
  const put = (path: string, data: Data, merge?: boolean) => {
    for (const v of Object.values(data)) if (v === undefined) throw new Error(`undefined value written to ${path}`);
    writes.push(path);
    docs.set(path, merge ? { ...docs.get(path), ...copy(data) } : copy(data));
  };
  const change = (path: string, data: Data) => {
    if (!docs.has(path)) throw new Error(`NOT_FOUND ${path}`);
    put(path, data, true);
  };
  type Ref = {
    id: string; path: string; collection(n: string): ReturnType<typeof collection>;
    get(): Promise<ReturnType<typeof snap>>; set(d: Data, o?: { merge?: boolean }): Promise<void>;
    update(d: Data): Promise<void>; delete(): Promise<void>;
  };
  function doc(path: string): Ref {
    return {
      id: path.split("/").pop()!, path,
      collection: (n: string) => collection(`${path}/${n}`),
      get: async () => snap(path),
      set: async (d, o) => put(path, d, o?.merge),
      update: async (d) => change(path, d),
      delete: async () => { docs.delete(path); },
    };
  }
  /** Only `in`. */
  const search = (paths: () => string[]) => (field: string, op: string, values: unknown[]) => {
    if (op !== "in" || values.length > 30) throw new Error("only `in` with up to 30 values");
    return { get: async () => {
      const hits = paths().filter((k) => values.includes(docs.get(k)![field]));
      return { docs: hits.map(snap), empty: hits.length === 0, size: hits.length };
    } };
  };
  function collection(path: string) {
    const depth = path.split("/").length + 1;
    return {
      where: search(() => [...docs.keys()].filter((k) => k.startsWith(`${path}/`) && k.split("/").length === depth)),
      doc: (id?: string) => doc(`${path}/${id ?? `auto${++auto}`}`),
      add: async (d: Data) => { const r = doc(`${path}/auto${++auto}`); await r.set(d); return r; },
      get: async () => {
        const hits = [...docs.keys()].filter((k) => k.startsWith(`${path}/`) && k.split("/").length === depth);
        return { docs: hits.map(snap), empty: hits.length === 0, size: hits.length };
      },
    };
  }

  // Transactions run one at a time, as if every one of them conflicted.
  let queue: Promise<unknown> = Promise.resolve();
  const db = {
    collection,
    collectionGroup: (name: string) => ({ where: search(() => [...docs.keys()].filter((k) => k.split("/").at(-2) === name)) }),
    runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const run = queue.then(async () => {
        const later: (() => void)[] = [];
        const out = await fn({
          get: async (r: Ref) => (r.path ? snap(r.path) : r.get()),
          set: (r: Ref, d: Data, o?: { merge?: boolean }) => { later.push(() => put(r.path, d, o?.merge)); },
          update: (r: Ref, d: Data) => { later.push(() => change(r.path, d)); },
        });
        later.forEach((w) => w());
        return out;
      });
      queue = run.catch(() => {});
      return run;
    },
  };
  return { db, docs, writes, reads: () => reads };
}
