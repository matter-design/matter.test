/**
 * Pick which passages the plan step sees. Instead of sending every chunk of every source, keep the chunks a
 * requirement cited plus the ones most similar to it, under a character budget. Pure and embedding-agnostic:
 * the caller embeds the requirement queries (worker from the DB vectors, eval from the local model) and passes
 * them in, so the worker and the eval select identically and this stays unit-testable.
 */
export type RetrievalChunk = { id: string; text: string; embedding?: number[] | null };
export type RetrievalRequirement = { text: string; sourceChunkIds: string[] };

export type SelectOptions = {
  /** Most-similar chunks to keep per requirement. */
  perRequirement?: number;
  /** Below this many characters the whole set is sent as-is — retrieval isn't worth it. */
  minCharsToTrim?: number;
  /** Ceiling on selected characters (cited chunks are always kept, even past it). */
  maxChars?: number;
};

export type Selection<T> = { chunks: T[]; retrieved: boolean; reason: string; keptChars: number; totalChars: number };

export const RETRIEVAL_DEFAULTS = { perRequirement: 6, minCharsToTrim: 60_000, maxChars: 120_000 };
const DEFAULTS = RETRIEVAL_DEFAULTS;

/** The mxbai retrieval model wants queries (not documents) prefixed; prepend this when embedding a requirement. */
export const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";

/** The text to embed as a requirement's query. */
export const requirementQueryText = (r: { title?: string | null; text: string; acceptanceCriteria?: string[] }) =>
  `${r.title ? `${r.title}\n` : ""}${r.text}${r.acceptanceCriteria?.length ? `\n${r.acceptanceCriteria.join("\n")}` : ""}`;

export function cosine(a: number[], b: number[]): number {
  let dot = 0, na = 0, nb = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return na && nb ? dot / Math.sqrt(na * nb) : 0;
}

/**
 * Select the passages to send to the plan. `queryVectors` is aligned to `requirements` (null where a query
 * couldn't be embedded). Falls back to the whole set when it's small, and to cited-only (filled under budget)
 * when there are no usable vectors — the same shape the plan used before retrieval.
 */
export function selectPassages<T extends RetrievalChunk>(
  requirements: RetrievalRequirement[],
  queryVectors: (number[] | null)[],
  chunks: T[],
  opts: SelectOptions = {},
): Selection<T> {
  const { perRequirement, minCharsToTrim, maxChars } = { ...DEFAULTS, ...opts };
  const totalChars = chunks.reduce((n, c) => n + c.text.length, 0);
  const order = new Map(chunks.map((c, i) => [c.id, i]));
  const byOrder = (a: T, b: T) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0);
  const citedIds = new Set(requirements.flatMap((r) => r.sourceChunkIds));

  if (totalChars <= minCharsToTrim) return { chunks, retrieved: false, reason: "set under trim threshold", keptChars: totalChars, totalChars };

  const fill = (reason: string): Selection<T> => {
    const res = new Map<string, T>();
    let chars = 0;
    const add = (c: T) => {
      if (res.has(c.id)) return;
      res.set(c.id, c);
      chars += c.text.length;
    };
    for (const c of chunks) if (citedIds.has(c.id)) add(c); // cited always, even past the budget
    for (const c of chunks) if (!res.has(c.id) && chars + c.text.length <= maxChars) add(c);
    return { chunks: [...res.values()].sort(byOrder), retrieved: false, reason, keptChars: chars, totalChars };
  };

  const scorable = chunks.filter((c) => c.embedding && c.embedding.length);
  const usableQueries = queryVectors.filter((v): v is number[] => !!v && v.length > 0);
  if (!scorable.length || !usableQueries.length) return fill("no usable embeddings; cited-only");

  // Best similarity of each chunk to any requirement query, and the union of each requirement's top-N.
  const best = new Map<string, number>();
  const pool = new Set<string>();
  requirements.forEach((_, i) => {
    const q = queryVectors[i];
    if (!q || !q.length) return;
    const ranked = scorable.map((c) => ({ id: c.id, s: cosine(q, c.embedding!) })).sort((a, b) => b.s - a.s);
    for (const { id, s } of ranked) best.set(id, Math.max(best.get(id) ?? -Infinity, s));
    for (const { id } of ranked.slice(0, perRequirement)) pool.add(id);
  });

  const res = new Map<string, T>();
  let chars = 0;
  const add = (c: T) => {
    if (res.has(c.id)) return;
    res.set(c.id, c);
    chars += c.text.length;
  };
  for (const c of chunks) if (citedIds.has(c.id)) add(c); // cited always
  const candidates = chunks.filter((c) => pool.has(c.id) && !res.has(c.id)).sort((a, b) => (best.get(b.id) ?? -1) - (best.get(a.id) ?? -1));
  for (const c of candidates) if (chars + c.text.length <= maxChars) add(c);

  return { chunks: [...res.values()].sort(byOrder), retrieved: true, reason: `top-${perRequirement}/req`, keptChars: chars, totalChars };
}
