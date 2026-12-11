import { describe, expect, it } from "vitest";
import { cosine, selectPassages, requirementQueryText, type RetrievalChunk, type RetrievalRequirement } from "../src/retrieval";

// Chunks on three axes; two along x, two along y, one along z. Longer text so the tiny set still trips the trim threshold.
const body = (s: string) => s.repeat(2000); // ~ per-chunk chars to exceed minCharsToTrim in tests
const ch = (id: string, v: number[]): RetrievalChunk & { text: string } => ({ id, text: body(id + " "), embedding: v });
const chunks = [
  ch("x1", [1, 0, 0]),
  ch("x2", [0.9, 0.1, 0]),
  ch("y1", [0, 1, 0]),
  ch("y2", [0, 0.9, 0.1]),
  ch("z1", [0, 0, 1]),
];
const reqs: RetrievalRequirement[] = [
  { text: "about x", sourceChunkIds: [] },
  { text: "about y", sourceChunkIds: [] },
];
const qvecs = [[1, 0, 0], [0, 1, 0]];
const opts = { perRequirement: 1, minCharsToTrim: 1000, maxChars: 1_000_000 };

describe("selectPassages", () => {
  it("keeps the top chunk per requirement and drops the unrelated one", () => {
    const s = selectPassages(reqs, qvecs, chunks, opts);
    expect(s.retrieved).toBe(true);
    const ids = s.chunks.map((c) => c.id).sort();
    expect(ids).toEqual(["x1", "y1"]); // top-1 for x, top-1 for y; z1 excluded
    expect(s.chunks.map((c) => c.id)).toEqual(["x1", "y1"]); // original order preserved
  });

  it("always keeps cited chunks even when they aren't similar", () => {
    const s = selectPassages([{ text: "about x", sourceChunkIds: ["z1"] }], [[1, 0, 0]], chunks, opts);
    expect(s.chunks.map((c) => c.id)).toContain("z1"); // cited
    expect(s.chunks.map((c) => c.id)).toContain("x1"); // top-1 similar
  });

  it("sends everything when the set is under the trim threshold", () => {
    const s = selectPassages(reqs, qvecs, chunks, { ...opts, minCharsToTrim: 10_000_000 });
    expect(s.retrieved).toBe(false);
    expect(s.chunks).toHaveLength(5);
  });

  it("falls back to cited-only (filled under budget) when there are no vectors", () => {
    const noVec = chunks.map((c) => ({ ...c, embedding: null }));
    const s = selectPassages([{ text: "x", sourceChunkIds: ["x1"] }], [null], noVec, { ...opts, maxChars: body("x1 ").length + 10 });
    expect(s.retrieved).toBe(false);
    expect(s.chunks.map((c) => c.id)).toEqual(["x1"]); // cited kept; budget blocks the rest
  });

  it("respects the char budget for retrieved (non-cited) chunks", () => {
    // Budget fits only one extra chunk beyond nothing cited.
    const s = selectPassages(reqs, qvecs, chunks, { perRequirement: 2, minCharsToTrim: 1000, maxChars: body("x1 ").length + 10 });
    expect(s.chunks).toHaveLength(1);
    expect(s.keptChars).toBeLessThanOrEqual(body("x1 ").length + 10);
  });

  it("cosine of orthogonal is 0 and identical is 1", () => {
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
  });

  it("builds a requirement query from title, text and acceptance criteria", () => {
    expect(requirementQueryText({ title: "Promo", text: "valid code", acceptanceCriteria: ["shows discount"] })).toBe("Promo\nvalid code\nshows discount");
  });
});
