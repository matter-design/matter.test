/**
 * Figma, through the REST API v1 with one personal access token: enough to read a design node (its text,
 * structure and a rendered PNG) so it can be compared against the live page by the figma-compare skill/job.
 * https://www.figma.com/developers/api
 *
 * SCAFFOLD: the reader + the LLM diff are real, but nothing in the worker invokes this yet. See
 * apps/worker/src/figma-compare.ts and the .claude/skills/figma-compare skill.
 */
import { z } from "zod/v4";
import type { StructuredModel } from "./claude";
import { EXTRACT_MODEL } from "./claude";

export type FigmaConfig = { token: string };

export class FigmaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FigmaError";
  }
}

export const FIGMA_NOT_SET_UP =
  "Figma isn't set up on the worker: put FIGMA_TOKEN (a personal access token) in .env and restart the worker.";

/** Connection settings from the environment. */
export function figmaConfigFromEnv(env: NodeJS.ProcessEnv = process.env): FigmaConfig | null {
  const token = env.FIGMA_TOKEN || env.FIGMA_API_TOKEN;
  return token ? { token } : null;
}

export type FigmaRef = { fileKey: string; nodeId: string | null };

/**
 * Parse a figma.com URL into a file key and node id. Handles design/, board/, slides/, make/ and branch/ forms.
 * Node ids in URLs use "-"; the API wants ":".
 */
export function parseFigmaRef(url: string): FigmaRef {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    throw new FigmaError(`Not a Figma URL: ${url}`);
  }
  const parts = u.pathname.split("/").filter(Boolean); // e.g. ["design", ":key", ":name"]
  const kind = parts[0];
  let fileKey = parts[1] ?? "";
  // figma.com/design/:key/branch/:branchKey/:name -> the branch key is the file key
  const branchAt = parts.indexOf("branch");
  if (branchAt !== -1 && parts[branchAt + 1]) fileKey = parts[branchAt + 1]!;
  if (kind === "make") fileKey = parts[1] ?? fileKey;
  if (!fileKey) throw new FigmaError(`Couldn't find a file key in ${url}`);
  const raw = u.searchParams.get("node-id");
  const nodeId = raw ? raw.replace(/-/g, ":") : null;
  return { fileKey, nodeId };
}

type Fetch = typeof fetch;

/** Figma node trees can be enormous (a whole page/section). Cap the download so a giant node fails cleanly. */
const MAX_RESPONSE_BYTES = 40_000_000; // 40 MB

async function readCappedBytes(res: Response, maxBytes: number, what: string): Promise<Buffer> {
  const reader = res.body?.getReader();
  if (!reader) return Buffer.from(await res.arrayBuffer());
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new FigmaError(
        `Too large (over ${Math.round(maxBytes / 1e6)} MB) when ${what}. ` +
          `If this is a whole page or section, deep-link to a single screen frame instead: select the frame in Figma, right-click → Copy/Paste as → Copy link to selection.`,
      );
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

async function readCapped(res: Response, maxBytes: number, what: string): Promise<string> {
  return (await readCappedBytes(res, maxBytes, what)).toString("utf8");
}

async function call<T>(cfg: FigmaConfig, f: Fetch, path: string, what: string): Promise<T> {
  let res: Response;
  try {
    res = await f(`https://api.figma.com${path}`, { headers: { "X-Figma-Token": cfg.token } });
  } catch (e) {
    const code = (e as { cause?: { code?: string } }).cause?.code ?? (e as Error).name;
    throw new FigmaError(`Couldn't reach the Figma API when ${what} (${code}). Check the worker's network/DNS and that api.figma.com is reachable.`);
  }
  const body = await readCapped(res, MAX_RESPONSE_BYTES, what);
  if (res.status === 403) throw new FigmaError(`Figma rejected the token when ${what} (403). Check FIGMA_TOKEN is valid and has access to this file.`);
  if (res.status === 404) throw new FigmaError(`Figma couldn't find it when ${what} (404 — wrong file key or node id?).`);
  if (!res.ok) throw new FigmaError(`Figma API error (${res.status}) when ${what}: ${body.slice(0, 200)}`);
  let json: unknown;
  try { json = JSON.parse(body); } catch { throw new FigmaError(`Figma returned a non-JSON response (${res.status}) when ${what}: ${body.slice(0, 200)}`); }
  if (json === null || typeof json !== "object") throw new FigmaError(`Figma returned an empty response when ${what}.`);
  return json as T;
}

/** The node's identity — name only; no giant JSON tree (we read the design visually). */
export type DesignSummary = { fileKey: string; nodeId: string; name: string };
/** A rendered design image, ready to send to a vision model. */
export type DesignImage = { mediaType: string; dataB64: string; bytes: number };

type FigmaNodeMeta = { name?: string; type?: string };

/** Read just the node's name (depth=1, tiny) — not its full tree, which can be hundreds of MB. */
export async function readDesignMeta(cfg: FigmaConfig, ref: FigmaRef, f: Fetch = fetch): Promise<DesignSummary> {
  if (!ref.nodeId) throw new FigmaError("No node id in the Figma link — deep-link to the specific screen (the URL should contain node-id=...).");
  const data = await call<{ nodes: Record<string, { document?: FigmaNodeMeta }> }>(
    cfg,
    f,
    `/v1/files/${ref.fileKey}/nodes?ids=${encodeURIComponent(ref.nodeId)}&depth=1`,
    "reading the design node",
  );
  const doc = data.nodes?.[ref.nodeId]?.document;
  if (!doc) throw new FigmaError("Figma returned no document for that node id.");
  return { fileKey: ref.fileKey, nodeId: ref.nodeId, name: doc.name ?? "(unnamed)" };
}

/** A rendered-image URL for the node (expires; download promptly). */
export async function renderDesignNode(cfg: FigmaConfig, ref: FigmaRef, f: Fetch = fetch, scale = 1, format: "png" | "jpg" = "png"): Promise<string | null> {
  if (!ref.nodeId) return null;
  const data = await call<{ images: Record<string, string | null>; err?: string | null }>(
    cfg,
    f,
    `/v1/images/${ref.fileKey}?ids=${encodeURIComponent(ref.nodeId)}&format=${format}&scale=${scale}`,
    "rendering the design node",
  );
  return data.images?.[ref.nodeId] ?? null;
}

const MAX_IMAGE_BYTES = 5_000_000; // Anthropic per-image limit
const MEASURE_CAP = 30_000_000; // how much we'll pull just to measure/resize

async function downloadImage(url: string, f: Fetch, what: string): Promise<{ mediaType: string; buf: Buffer }> {
  let res: Response;
  try { res = await f(url); } catch (e) {
    throw new FigmaError(`Couldn't download the rendered design image (${(e as { cause?: { code?: string } }).cause?.code ?? (e as Error).name}).`);
  }
  if (!res.ok) throw new FigmaError(`Couldn't download the rendered design image (HTTP ${res.status}).`);
  const mediaType = (res.headers.get("content-type") || "image/png").split(";")[0]!.trim();
  return { mediaType, buf: await readCappedBytes(res, MEASURE_CAP, what) };
}

/**
 * Render the node to an image that fits the model's 5MB/image limit. Full-size PNG first; if too big,
 * re-render as JPEG at a scale sized to the overflow, then once more smaller. A large SECTION still works,
 * just at lower resolution — a focused frame stays crisp.
 */
export async function renderDesignImage(cfg: FigmaConfig, ref: FigmaRef, f: Fetch = fetch): Promise<DesignImage & { url: string; scale: number; format: string }> {
  if (!ref.nodeId) throw new FigmaError("No node id in the Figma link — deep-link to a specific screen or frame.");
  const target = 4_500_000;
  const attempts: { scale: number; format: "png" | "jpg" }[] = [{ scale: 1, format: "png" }];
  let last: { mediaType: string; buf: Buffer; url: string; scale: number; format: string } | null = null;
  for (let i = 0; i < 3; i++) {
    const a = attempts[i];
    if (!a) break;
    const url = await renderDesignNode(cfg, ref, f, a.scale, a.format);
    if (!url) throw new FigmaError("Figma didn't return a rendered image for that node — check the node id.");
    const { mediaType, buf } = await downloadImage(url, f, `rendering the design (scale ${a.scale}, ${a.format})`);
    last = { mediaType, buf, url, scale: a.scale, format: a.format };
    if (buf.byteLength <= MAX_IMAGE_BYTES) break;
    // Area scales with scale^2; pick the next scale to land near `target`, as JPEG (far smaller for photos).
    const next = Math.max(0.2, Math.min(0.9, a.scale * Math.sqrt(target / buf.byteLength)));
    attempts.push({ scale: Number(next.toFixed(3)), format: "jpg" });
  }
  if (!last) throw new FigmaError("Figma didn't return a rendered image for that node.");
  if (last.buf.byteLength > MAX_IMAGE_BYTES) {
    throw new FigmaError(`The design renders larger than ${Math.round(MAX_IMAGE_BYTES / 1e6)}MB even after downscaling (${(last.buf.byteLength / 1e6).toFixed(1)}MB). Compare a single frame instead of a whole section/page.`);
  }
  return { mediaType: last.mediaType, dataB64: last.buf.toString("base64"), bytes: last.buf.byteLength, url: last.url, scale: last.scale, format: last.format };
}

/** What the browser side supplies about the live page. Text-level; the diff is semantic, not pixel. */
export type PageSummary = { url: string; title?: string; texts: string[] };

/** One divergence the model found. Mirrors FindingInput fields so it maps straight through. */
const FigmaDiffFinding = z.object({
  rule: z.string().describe('stable id, e.g. "figma.missing-field", "figma.label-mismatch", "figma.option-mismatch", "figma.state-missing", "figma.style-drift"'),
  severity: z.enum(["critical", "high", "medium", "low", "info"]),
  title: z.string(),
  detail: z.string().describe('What the design shows vs. what the page shows.'),
  figmaNode: z.string().nullable(),
  selector: z.string().nullable().describe("A page selector or region, when known."),
  pageAnchor: z.string().nullable().describe("A short exact snippet copied from the PAGE's visible text (above) that sits at or nearest this issue, so it can be located on the page and highlighted. Null when the issue is about something absent from the page (nothing to point at)."),
});
export const FigmaDiff = z.object({
  matches: z.number().int().describe("How many checked items matched."),
  findings: z.array(FigmaDiffFinding),
});
export type FigmaDiff = z.infer<typeof FigmaDiff>;

const DIFF_SYSTEM = [
  "You are doing design QA: comparing a Figma design against a live web page (the implementation).",
  "You are given an IMAGE of the design (the intended spec) and the live page's visible text. Report where the implementation diverges from the design.",
  "Read the design image for its fields/elements, their order, labels and copy, required markers, option lists, button/CTA text, and visible states.",
  "Compare them against the page text. Emit one finding per real divergence. Do not invent divergences you cannot see.",
  "If the design image is a long page and its lower text is too small to read, only report divergences you are confident about.",
  "Severity: missing/extra field or missing required marker => high; wrong label/option list => medium; minor copy/style => low.",
  "Set figmaNode/selector to null when you can't attribute precisely. Count genuine matches in `matches`.",
  "For pageAnchor, copy a short exact phrase from the PAGE visible-text list that marks where the issue is on the page (e.g. the button or heading text), so it can be found and highlighted. Use null when the issue is that something is missing from the page.",
].join("\n");

/** One structured, vision model call: the design IMAGE vs the page's text. */
export async function compareDesignToPage(
  model: StructuredModel,
  input: { design: DesignSummary; designImage: DesignImage; page: PageSummary },
): Promise<{ diff: FigmaDiff; usage: import("./claude").Usage; model: string }> {
  const user = [
    `DESIGN: the attached image is Figma node "${input.design.name}" (id ${input.design.nodeId}).`,
    "",
    `PAGE (${input.page.url}${input.page.title ? ` — "${input.page.title}"` : ""}), visible text:`,
    input.page.texts.map((t) => `- ${t}`).join("\n") || "(no text found)",
  ].join("\n");
  const res = await model({ schema: FigmaDiff, system: DIFF_SYSTEM, user, images: [{ mediaType: input.designImage.mediaType, dataB64: input.designImage.dataB64 }], effort: "medium", model: EXTRACT_MODEL });
  return { diff: res.data, usage: res.usage, model: res.model };
}
