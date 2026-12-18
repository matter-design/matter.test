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
}

export interface CapturePageOptions {
  userAgent?: string;
  storageState?: BrowserContextOptions["storageState"];
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  /** Max text snippets to keep (longest/first wins past this). */
  maxTexts?: number;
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
    return { url, title, texts };
  } finally {
    await context.close();
  }
}
