/**
 * Lightweight page-text capture for figma-compare: open the page and collect its visible text so the
 * design-vs-page diff (semantic, not pixel) has something to compare. Reuses the bundler-shim context.
 */
import type { Browser, BrowserContextOptions } from "playwright";
import { newContext } from "./browser-shim";

export interface PageTextCapture {
  url: string;
  title?: string;
  texts: string[];
  /** Full-page PNG, when opts.screenshot is set. */
  screenshot?: Buffer;
}

export interface CapturePageOptions {
  userAgent?: string;
  storageState?: BrowserContextOptions["storageState"];
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  /** Max text snippets to keep (longest/first wins past this). */
  maxTexts?: number;
  /** Also capture a full-page screenshot (returned as `screenshot`). */
  screenshot?: boolean;
}

/** Visible text of interactive + labelled elements, de-duped and trimmed. Runs in the page. */
function extractTexts(limit: number): string[] {
  const sel = "h1,h2,h3,h4,h5,h6,label,button,a,[role=button],[role=link],legend,th,summary,option,input[placeholder],[aria-label]";
  const out: string[] = [];
  const seen = new Set<string>();
  for (const el of Array.from(document.querySelectorAll(sel))) {
    const node = el as HTMLElement & { placeholder?: string };
    const style = window.getComputedStyle(node);
    if (style.display === "none" || style.visibility === "hidden") continue;
    const t = (node.getAttribute("aria-label") || node.placeholder || node.innerText || node.textContent || "").trim().replace(/\s+/g, " ");
    if (!t || t.length > 200 || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= limit) break;
  }
  return out;
}

export async function capturePageText(browser: Browser, url: string, opts: CapturePageOptions = {}): Promise<PageTextCapture> {
  const context = await newContext(browser, {
    userAgent: opts.userAgent,
    storageState: opts.storageState,
    viewport: opts.viewport ?? { width: 1440, height: 900 },
  });
  try {
    const page = await context.newPage();
    const timeout = opts.timeoutMs ?? 30_000;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
    const title = await page.title().catch(() => undefined);
    const texts = await page.evaluate(extractTexts, opts.maxTexts ?? 300);
    const screenshot = opts.screenshot ? await page.screenshot({ fullPage: true }).catch(() => undefined) : undefined;
    return { url, title, texts, screenshot };
  } finally {
    await context.close();
  }
}

/** A region to outline on the captured page, located by a snippet of its visible text. */
export interface PageHighlight {
  text: string;
  label: string;
  /** severity key -> colour */
  color: "critical" | "high" | "medium" | "low" | "info";
}

/** Injected into the page: outline the tightest visible element matching each anchor and add a numbered badge. */
function applyHighlights(items: { text: string; label: string; color: string }[]): number {
  const palette: Record<string, string> = { critical: "#c0362c", high: "#c0362c", medium: "#b45309", low: "#4338ca", info: "#2563eb" };
  const SEL = "h1,h2,h3,h4,h5,h6,label,button,a,[role=button],[role=link],span,p,li,strong,em,td,th";
  const norm = (t: string | null) => (t || "").trim().replace(/\s+/g, " ").toLowerCase();
  let placed = 0;
  for (const it of items) {
    const needle = norm(it.text);
    if (!needle) continue;
    let target: Element | null = null;
    for (const el of Array.from(document.querySelectorAll(SEL))) {
      if (!norm(el.textContent).includes(needle)) continue;
      // prefer the tightest element: none of its children also contains the text
      if (Array.from(el.children).some((c) => norm(c.textContent).includes(needle))) continue;
      const r = el.getBoundingClientRect();
      const st = window.getComputedStyle(el);
      if (r.width < 1 || r.height < 1 || st.visibility === "hidden" || st.display === "none") continue;
      target = el;
      break;
    }
    if (!target) continue;
    placed++;
    const r = target.getBoundingClientRect();
    const color = palette[it.color] || "#2563eb";
    const box = document.createElement("div");
    Object.assign(box.style, { position: "absolute", left: r.left + window.scrollX - 3 + "px", top: r.top + window.scrollY - 3 + "px", width: r.width + 6 + "px", height: r.height + 6 + "px", border: "2px solid " + color, borderRadius: "3px", boxShadow: "0 0 0 2px rgba(255,255,255,0.65)", zIndex: "2147483646", pointerEvents: "none" });
    const badge = document.createElement("div");
    badge.textContent = it.label;
    Object.assign(badge.style, { position: "absolute", left: r.left + window.scrollX - 3 + "px", top: Math.max(0, r.top + window.scrollY - 21) + "px", background: color, color: "#fff", font: "600 12px -apple-system,sans-serif", padding: "1px 6px", borderRadius: "3px", zIndex: "2147483647", pointerEvents: "none" });
    document.body.appendChild(box);
    document.body.appendChild(badge);
  }
  return placed;
}

/**
 * Open the page, hand its visible text to `buildHighlights` (which runs the compare and returns the regions to
 * mark), outline those regions on the page, then take a full-page screenshot with the highlights baked in.
 */
export async function capturePageForCompare(
  browser: Browser,
  url: string,
  opts: CapturePageOptions,
  buildHighlights: (texts: string[], title: string | undefined) => Promise<PageHighlight[]>,
): Promise<PageTextCapture & { located: number }> {
  const context = await newContext(browser, { userAgent: opts.userAgent, storageState: opts.storageState, viewport: opts.viewport ?? { width: 1440, height: 900 } });
  try {
    const page = await context.newPage();
    const timeout = opts.timeoutMs ?? 30_000;
    await page.goto(url, { waitUntil: "domcontentloaded", timeout });
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => undefined);
    const title = await page.title().catch(() => undefined);
    const texts = await page.evaluate(extractTexts, opts.maxTexts ?? 300);
    const highlights = await buildHighlights(texts, title);
    const located = highlights.length ? await page.evaluate(applyHighlights, highlights) : 0;
    const screenshot = await page.screenshot({ fullPage: true }).catch(() => undefined);
    return { url, title, texts, screenshot, located };
  } finally {
    await context.close();
  }
}
