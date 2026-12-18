import type { Browser, BrowserContextOptions, Locator, Page } from "playwright";
import type { SanityCondition, SanityStep, SanityStepResult, SanityVideoMode, SanityViewport } from "@mattertest/core";
import { newContext } from "./browser-shim";

const VP: Record<SanityViewport, { width: number; height: number; mobile: boolean }> = {
  desktop: { width: 1440, height: 900, mobile: false },
  mobile: { width: 390, height: 844, mobile: true },
};
// Console noise caused by the headless/automation context or third-party embeds, not by the site under test.
const IGNORED_CONSOLE = [
  /requestStorageAccess/i,          // storage-access API denied in automation (CookieYes, video embeds, iframes)
  /Failed to load resource.*(googletagmanager|google-analytics|doubleclick|facebook|hotjar|wistia|stripe|paypal)/i,
];
const isNoise = (t: string) => IGNORED_CONSOLE.some((re) => re.test(t));

const MENU_TOGGLE_SEL = '[aria-label*="menu" i], [aria-label*="navigation" i], .menu-toggle, .hamburger, .nav-icon, .wpmm-button, [class*="menu-toggle"], [class*="nav-toggle"], [class*="hamburger"]';
const DEFAULT_STEP_TIMEOUT = 10_000;
const DEFAULT_GOTO_TIMEOUT = 30_000;
// Per-run overridable (set at runSanityFlow entry). The sanity worker runs one flow at a time, so module-level is safe.
let STEP_TIMEOUT = DEFAULT_STEP_TIMEOUT;
let GOTO_TIMEOUT = DEFAULT_GOTO_TIMEOUT;
const SETTLE_TIMEOUT = 5_000;
const SHOT_SETTLE = 300; // ms to let dynamic UI settle before a per-step screenshot
const STEP_RETRIES = 2; // extra attempts for a failing step (transient flakiness)
const DOM_QUIET = 350;  // ms the DOM must stop mutating for the page to count as settled

export type ShotFn = (viewport: SanityViewport, index: number, png: Buffer) => Promise<string>;
export type SanityRunOptions = {
  baseUrl: string;
  viewport: SanityViewport;
  storageState?: BrowserContextOptions["storageState"];
  userAgent?: string;
  /** Persist a screenshot and return the URI to store on the step. */
  onShot?: ShotFn;
  /** Called after each step with (stepsDone, stepsTotal) so the caller can report progress. */
  onStep?: (done: number, total: number) => void | Promise<void>;
  /** If set, record a video of this viewport into this directory. */
  recordVideoDir?: string;
  /** Persist the recording (called with the saved file path when kept); returns the stored URI. */
  onVideo?: (viewport: SanityViewport, srcPath: string) => Promise<string | undefined>;
  /** off | on_failure (default) | always — decides whether a passing run's recording is kept. */
  videoMode?: SanityVideoMode;
  /** Extra attempts for a failing step (default STEP_RETRIES). */
  stepRetries?: number;
  /** Per-step element timeout, ms (default 10000). */
  stepTimeoutMs?: number;
  /** Page navigation timeout, ms (default 30000). */
  gotoTimeoutMs?: number;
};
export type SanityRunResult = { status: "pass" | "fail" | "error"; steps: SanityStepResult[]; consoleErrors: string[]; error?: string; video?: string };

/** Keep only elements actually visible, so a hidden duplicate (e.g. an off-canvas menu copy) can't win. */
function vis(page: Page, loc: Locator): Locator {
  return loc.and(page.locator(":visible"));
}
const MARK = "data-mt-pick";
/**
 * Scan the DOM for the visible element that best matches a human target like "Courses":
 * normalize text (trim trailing » › →), then prefer exact match > prefix > interactive
 * (a[href]/button/role) > in-nav > shortest label > highest on the page. Marks the winner
 * with a data attribute and returns whether one was found. Only considers visible elements.
 */
async function markBest(page: Page, name: string): Promise<boolean> {
  return await page.evaluate(({ name, MARK }) => {
    const norm = (s: string | null) => (s || "").replace(/\s+/g, " ").trim().toLowerCase().replace(/[\u00bb\u203a\u2192>]+\s*$/, "").trim();
    const want = norm(name);
    if (!want) return false;
    const vis = (el: Element) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el as HTMLElement);
      return !!(r.width || r.height) && cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) !== 0;
    };
    const nodes = Array.from(document.querySelectorAll("a,button,[role=button],[role=link],[role=radio],[role=checkbox],label,input[type=submit],input[type=button],summary,li"));
    const cands: { el: Element; cta: number; exact: number; starts: number; live: number; inNav: number; len: number; top: number }[] = [];
    for (const el of nodes) {
      if (!vis(el)) continue;
      const label = norm(el.getAttribute("aria-label")) || norm((el as HTMLInputElement).value) || norm(el.textContent);
      if (!label || !label.includes(want)) continue;
      const role = el.getAttribute("role");
      const type = (el.getAttribute("type") || "").toLowerCase();
      // Prioritise real clickables: buttons / links / menu items (2) > labels, list items, radios/checkboxes (1) > plain text (0).
      const primary = el.tagName === "BUTTON" || role === "button" || role === "link" || (el.tagName === "A" && !!el.getAttribute("href")) || (el.tagName === "INPUT" && (type === "submit" || type === "button"));
      const secondary = el.tagName === "LABEL" || el.tagName === "LI" || el.tagName === "SUMMARY" || role === "radio" || role === "checkbox";
      const cta = primary ? 2 : secondary ? 1 : 0;
      const href = el.getAttribute("href");
      const live = el.tagName === "A" ? (href && href !== "#" && !/^javascript:/i.test(href) ? 1 : 0) : 1; // an <a href="#"> is a dead CTA
      // skip a container that only wraps a smaller match, unless it is itself a clickable
      if (!cta && Array.from(el.children).some((c) => { const cl = norm(c.textContent); return cl.includes(want) && cl.length < label.length; })) continue;
      const r = el.getBoundingClientRect();
      cands.push({ el, cta, exact: label === want ? 1 : 0, starts: label.startsWith(want) ? 1 : 0, live, inNav: el.closest("nav,header,[role=navigation],[class*=menu],[class*=nav]") ? 1 : 0, len: label.length, top: r.top });
    }
    if (!cands.length) return false;
    cands.sort((a, b) => (b.exact - a.exact) || (b.cta - a.cta) || (b.starts - a.starts) || (b.live - a.live) || (b.inNav - a.inNav) || (a.len - b.len) || (a.top - b.top));
    document.querySelectorAll("[" + MARK + "]").forEach((e) => e.removeAttribute(MARK));
    cands[0]!.el.setAttribute(MARK, "1");
    return true;
  }, { name, MARK });
}
/**
 * Resolve a clickable element by what a person sees. Scans now; if nothing matches, opens a
 * collapsed nav (hamburger) and scrolls the page (triggering lazy content), re-scanning as it goes.
 * Falls back to first visible text match. Bounded by STEP_TIMEOUT.
 */
async function resolveClickable(page: Page, step: SanityStep): Promise<Locator> {
  if (step.selector) return vis(page, page.locator(step.selector)).first();
  const name = step.target;
  if (await markBest(page, name)) return page.locator("[" + MARK + "]");
  if (await revealHiddenNav(page, name)) return page.locator("[" + MARK + "]");
  const deadline = Date.now() + STEP_TIMEOUT;
  while (Date.now() < deadline) {
    const atBottom = await page.evaluate(() => { const b = window.scrollY; window.scrollBy(0, Math.round(window.innerHeight * 0.85)); return Math.ceil(window.scrollY) <= Math.ceil(b); }).catch(() => true);
    await page.waitForTimeout(250);
    if (await markBest(page, name)) return page.locator("[" + MARK + "]");
    if (atBottom) break;
  }
  // A hamburger/menu toggle often has no text or label (just an icon), so markBest can't name it. Match it by role/class.
  if (/\b(menu|hamburger|navigation|nav)\b/i.test(name)) {
    const toggle = vis(page, page.locator(MENU_TOGGLE_SEL)).first();
    if (await toggle.count().catch(() => 0)) return toggle;
  }
  return vis(page, page.getByText(name, { exact: false })).first();
}
/** A form field matched by its label, placeholder, or accessible name. */
function field(page: Page, step: SanityStep): Locator {
  if (step.selector) return vis(page, page.locator(step.selector)).first();
  const name = step.target;
  const base = page.getByLabel(name, { exact: false }).or(page.getByPlaceholder(name, { exact: false })).or(page.getByRole("textbox", { name, exact: false }));
  return vis(page, base).first();
}

/** Dismiss a cookie/consent banner so it can't intercept clicks. Privacy-preserving: prefers reject/close over accept. */
async function dismissOverlays(page: Page): Promise<void> {
  const labels = ["Reject All", "Reject all", "Decline", "Decline all", "Close", "Got it", "Accept All", "Accept all", "Accept", "I agree"];
  for (const name of labels) {
    const b = page.getByRole("button", { name, exact: false }).and(page.locator(":visible")).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(200);
      return;
    }
  }
}

/** Close an open off-canvas / hamburger menu whose overlay would intercept clicks (mm-menu, generic drawers). */
async function closeOpenMenus(page: Page): Promise<void> {
  await page.keyboard.press("Escape").catch(() => {});
  const blocker = page.locator('.mm-wrapper__blocker, [class*="menu-overlay"], [class*="drawer-overlay"], [class*="offcanvas"] [class*="close"], [aria-label*="close" i]').and(page.locator(":visible")).first();
  if (await blocker.isVisible().catch(() => false)) { await blocker.click({ timeout: 1000 }).catch(() => {}); await page.waitForTimeout(200); }
  // Clear scroll-lock classes some menus leave on <html>/<body> so the page can scroll again.
  await page.evaluate(() => {
    for (const el of [document.documentElement, document.body]) {
      el.className = el.className.replace(/\b\S*(mm-wrapper_(?:opened|opening|blocking)|menu-open|no-scroll|overflow-hidden|offcanvas-open)\S*/g, "").trim();
      if (el instanceof HTMLElement && el.style.position === "fixed") el.style.position = "";
    }
  }).catch(() => {});
}

/** Click resiliently: real click first; if an overlay/menu blocks it, clear them and retry; last resort a direct DOM click. */
async function clickEl(page: Page, el: Locator): Promise<void> {
  const h = el.first();
  // No match at all (e.g. a target with no accessible name) — fail fast instead of hanging on waits.
  if (!(await h.count().catch(() => 0))) throw new Error(`could not find an element to click`);
  // Menu parent: its label is a dead link ("" / "#") but the list item has a separate submenu-opener
  // (mm-btn_next / aria-haspopup). Clicking the label does nothing, so click the opener to expand the submenu.
  const expanded = await h.evaluate((n) => {
    if (!(n instanceof HTMLElement)) return false;
    const li = n.closest(".mm-listitem, li");
    if (!li) return false;
    const opener = li.querySelector('.mm-btn_next, [aria-haspopup="true"]') as HTMLElement | null;
    if (!opener || opener === n) return false;
    const href = n.getAttribute("href") ?? "";
    const deadParent = n.tagName === "A" && (href === "" || href === "#");
    if (deadParent || n.getAttribute("aria-haspopup") === "true") { opener.click(); return true; }
    return false;
  }).catch(() => false);
  if (expanded) { await page.waitForTimeout(300); return; }
  await h.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
  try { await h.click({ timeout: STEP_TIMEOUT }); return; }
  catch {
    await dismissOverlays(page);
    await closeOpenMenus(page);
    if (!(await h.count().catch(() => 0))) return; // the first click already navigated/removed it — treat as done
    await h.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
    try { await h.click({ timeout: 4000 }); return; }
    catch {
      // Something still intercepts a real pointer click — dispatch a direct DOM click (bypasses overlay hit-testing).
      await h.evaluate((n) => { if (n instanceof HTMLElement) n.click(); }, undefined, { timeout: 3000 });
    }
  }
}

/** Open a collapsed nav (mobile hamburger / off-canvas menu) so its items render. Returns true if it clicked a toggle. */
async function revealHiddenNav(page: Page, name?: string): Promise<boolean> {
  if (name && await markBest(page, name)) return true;
  // Open the drawer only if it isn't already open (clicking the toggle again would close it).
  const menuOpen = await page.evaluate(() =>
    /\bmm-wrapper_opened\b/.test(document.documentElement.className) ||
    !!document.querySelector('.mm-menu_opened, .mm-panel_opened, [class*="menu"][class*="open"], [class*="offcanvas"][class*="open"]')
  ).catch(() => false);
  if (!menuOpen) {
    const toggle = page.locator(
      '[aria-label*="menu" i], [aria-label*="navigation" i], .menu-toggle, .hamburger, .nav-icon, .wpmm-button, [class*="menu-toggle"], [class*="nav-toggle"], [class*="hamburger"], [aria-expanded="false"]'
    ).and(page.locator(":visible"));
    const n = Math.min(await toggle.count().catch(() => 0), 6);
    for (let i = 0; i < n; i++) {
      const t = toggle.nth(i);
      if (await t.isVisible().catch(() => false)) { await t.click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(400); break; }
    }
  }
  if (name && await markBest(page, name)) return true;
  // Expand submenus (mm-menu "next" openers / aria-haspopup toggles) so nested items like a course render.
  if (name) {
    const sel = '.mm-btn_next, [aria-haspopup="true"], .mm-listitem__btn';
    const count = Math.min(await page.locator(sel).and(page.locator(":visible")).count().catch(() => 0), 10);
    for (let i = 0; i < count; i++) {
      const opener = page.locator(sel).and(page.locator(":visible")).nth(i);
      if (!await opener.isVisible().catch(() => false)) continue;
      await opener.click({ timeout: 1200 }).catch(() => {});
      await page.waitForTimeout(300);
      if (await markBest(page, name)) return true;
      // return to the parent list so the next opener is reachable
      const back = page.locator('.mm-btn_prev, .mm-navbar__btn, [class*="back"]').and(page.locator(":visible")).first();
      if (await back.isVisible().catch(() => false)) { await back.click({ timeout: 1000 }).catch(() => {}); await page.waitForTimeout(250); }
    }
    return await markBest(page, name);
  }
  return true;
}
function withScheme(u: string): string {
  const s = u.trim();
  return s && !/^https?:\/\//i.test(s) ? `https://${s}` : s;
}
function resolveUrl(baseUrl: string, t: string): string {
  if (/^https?:\/\//i.test(t)) return t;
  const base = withScheme(baseUrl);
  if (!base) return t || "/";
  return new URL(t || "/", base).toString();
}
const firstLine = (m: string) => (m.split("\n")[0] ?? m).slice(0, 300);

/**
 * Resolve a locator the way a person scans a page: check what's on screen now,
 * and if it isn't there, scroll down one viewport at a time — pausing so lazy
 * sections can mount — until it appears or the page bottom is reached. Leaves the
 * match in view (so the step screenshot shows it). Throws if it's never found.
 */
async function scrollToFind(page: Page, locator: Locator, timeout: number): Promise<void> {
  const deadline = Date.now() + timeout;
  if (await locator.isVisible().catch(() => false)) {
    await locator.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
    return;
  }
  while (Date.now() < deadline) {
    const atBottom = await page.evaluate(() => {
      const before = window.scrollY;
      window.scrollBy(0, Math.round(window.innerHeight * 0.85));
      return Math.ceil(window.scrollY) <= Math.ceil(before); // didn't move => bottom
    }).catch(() => true);
    await page.waitForTimeout(250); // let lazy content load
    if (await locator.isVisible().catch(() => false)) {
      await locator.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
      return;
    }
    if (atBottom) break;
  }
  // Still not found: a collapsed nav (mobile hamburger / off-canvas menu) may be hiding it. Open it and re-check.
  if (await revealHiddenNav(page)) {
    if (await locator.isVisible().catch(() => false)) {
      await locator.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
      return;
    }
  }
  // A final wait surfaces the real "not found" timeout.
  await locator.first().waitFor({ state: "visible", timeout: Math.max(1000, deadline - Date.now()) });
}

/** Human-readable form of a condition, for the skipped-step detail. */
function describeCond(c: SanityCondition): string {
  if (c.kind === "cart_empty") return `cart is empty`;
  if (c.kind === "cart_not_empty") return `cart is not empty`;
  if (c.kind === "url") return `URL contains "${c.target}"`;
  if (c.kind === "not_visible") return `"${c.target}" not visible`;
  return `"${c.target}" visible`;
}
/** Evaluate a step precondition against the current page. markBest(name) is true when a visible match exists. */
/** Best-effort: is the cart empty? Reads a cart-count badge (e.g. WooCommerce .mini-cart-count); 0/none = empty. */
async function cartIsEmpty(page: Page): Promise<boolean> {
  return await page.evaluate(() => {
    const countEls = Array.from(document.querySelectorAll('.mini-cart-count, .cart-contents-count, [class*="cart-count"], [class*="basket-count"], [class*="cart"][class*="count"]'));
    let sawCount = false;
    for (const el of countEls) {
      const n = parseInt((el.textContent || "").replace(/[^\d]/g, ""), 10);
      if (!Number.isNaN(n)) { sawCount = true; if (n > 0) return false; }
    }
    if (sawCount) return true; // a count badge exists and none is positive => empty
    for (const a of Array.from(document.querySelectorAll('a[href*="cart" i], [class*="cart" i]'))) {
      const m = (a.textContent || "").match(/\b(\d+)\b/);
      if (m && parseInt(m[1]!, 10) > 0) return false;
    }
    return true; // nothing indicates items => treat as empty
  }).catch(() => true);
}
async function evalCondition(page: Page, c: SanityCondition): Promise<boolean> {
  if (c.kind === "cart_empty") return await cartIsEmpty(page);
  if (c.kind === "cart_not_empty") return !(await cartIsEmpty(page));
  if (c.kind === "url") return page.url().toLowerCase().includes((c.target || "").toLowerCase());
  const present = await markBest(page, c.target).catch(() => false);
  return c.kind === "not_visible" ? !present : present;
}

/** Wait for the page to settle after a state change: network idle, then the DOM quiet for DOM_QUIET ms (capped). */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("networkidle", { timeout: SETTLE_TIMEOUT }).catch(() => {});
  await page.evaluate((quiet) => new Promise<void>((resolve) => {
    let timer = 0;
    let cap = 0;
    const finish = () => { clearTimeout(timer); clearTimeout(cap); obs.disconnect(); resolve(); };
    const obs = new MutationObserver(() => { clearTimeout(timer); timer = window.setTimeout(finish, quiet); });
    timer = window.setTimeout(finish, quiet);
    cap = window.setTimeout(finish, 3000);
    obs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, characterData: true });
  }), DOM_QUIET).catch(() => {});
}

async function runStep(page: Page, step: SanityStep, baseUrl: string): Promise<Locator | undefined> {
  const v = step.value ?? "";
  switch (step.action) {
    case "goto":
      await page.goto(resolveUrl(baseUrl, step.target), { waitUntil: "domcontentloaded", timeout: GOTO_TIMEOUT });
      await dismissOverlays(page);
      await settle(page);
      return undefined;
    case "click": { const el = await resolveClickable(page, step); await clickEl(page, el); await settle(page); return el; }
    case "hover": { const el = await resolveClickable(page, step); await el.first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); await el.first().hover({ timeout: STEP_TIMEOUT }); await settle(page); return el; }
    case "fill": { const el = field(page, step); await scrollToFind(page, el, STEP_TIMEOUT); await el.fill(v, { timeout: STEP_TIMEOUT }); await settle(page); return el; }
    case "select": { const el = field(page, step); await scrollToFind(page, el, STEP_TIMEOUT); await el.selectOption({ label: v }, { timeout: STEP_TIMEOUT }); await settle(page); return el; }
    case "press": { await page.keyboard.press(v || "Enter"); await settle(page); return undefined; }
    case "wait": await page.waitForTimeout(Math.min(Number(v) || 1000, 15_000)); return undefined;
    case "expect_text": { const el = page.getByText(v || step.target, { exact: false }).first(); await scrollToFind(page, el, STEP_TIMEOUT); return el; }
    case "expect_visible": { const el = await resolveClickable(page, step); await el.first().waitFor({ state: "visible", timeout: STEP_TIMEOUT }); return el; }
    case "expect_url": {
      const want = v || step.target;
      try { await page.waitForURL((u) => u.toString().includes(want), { timeout: STEP_TIMEOUT }); }
      catch { throw new Error(`URL did not contain "${want}" (was ${page.url()})`); }
      return undefined;
    }
    default: throw new Error(`Unknown action ${step.action as string}`);
  }
}

/** Screenshot the viewport with the step's element centered and outlined, so the shot clearly shows what was acted on. */
async function shot(page: Page, el?: Locator): Promise<Buffer> {
  const target = el ?? page.locator("[" + MARK + "]");
  try {
    const h = target.first();
    if (await h.count()) {
      await h.evaluate((n: HTMLElement) => {
        (n as any).__mtOutline = n.style.outline;
        (n as any).__mtOffset = n.style.outlineOffset;
        n.style.outline = "3px solid #ff2d55";
        n.style.outlineOffset = "2px";
        n.scrollIntoView({ block: "center", inline: "center" });
      });
      await page.waitForTimeout(150);
    }
  } catch { /* element may have detached (e.g. after navigation) — fall back to a plain shot */ }
  // Let dynamic UI (menu openers/panels injected by JS, animations) finish rendering before capturing.
  await page.waitForTimeout(SHOT_SETTLE);
  const png = await page.screenshot({ timeout: 5000 }).catch(() => Buffer.alloc(0));
  try {
    const h = target.first();
    if (await h.count()) await h.evaluate((n: HTMLElement) => { n.style.outline = (n as any).__mtOutline ?? ""; n.style.outlineOffset = (n as any).__mtOffset ?? ""; });
  } catch { /* ignore cleanup errors */ }
  return png;
}

/** Run one flow on one viewport. Stops at the first failed step and marks the rest skipped; never throws. */
export async function runSanityFlow(browser: Browser, steps: SanityStep[], o: SanityRunOptions): Promise<SanityRunResult> {
  STEP_TIMEOUT = o.stepTimeoutMs ?? DEFAULT_STEP_TIMEOUT;
  GOTO_TIMEOUT = o.gotoTimeoutMs ?? DEFAULT_GOTO_TIMEOUT;
  const vp = VP[o.viewport];
  const consoleErrors: string[] = [];
  const results: SanityStepResult[] = [];
  let context;
  try {
    context = await newContext(browser, {
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile,
      hasTouch: vp.mobile,
      reducedMotion: "reduce",
      userAgent: o.userAgent,
      storageState: o.storageState,
      ...(o.recordVideoDir ? { recordVideo: { dir: o.recordVideoDir, size: { width: vp.width, height: vp.height } } } : {}),
    });
  } catch (e) {
    return { status: "error", steps: [], consoleErrors, error: firstLine((e as Error).message) };
  }
  const page = await context.newPage();
  const rec = page.video();
  page.on("console", (m) => { if (m.type() === "error" && !isNoise(m.text())) consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => { if (!isNoise(e.message)) consoleErrors.push(e.message); });

  // If the flow doesn't start by navigating, load the site first so the first click/expect has a real page.
  if (o.baseUrl && steps[0]?.action !== "goto") {
    try {
      await page.goto(withScheme(o.baseUrl), { waitUntil: "domcontentloaded", timeout: GOTO_TIMEOUT });
      await page.waitForLoadState("networkidle", { timeout: SETTLE_TIMEOUT }).catch(() => {});
      await dismissOverlays(page);
    } catch { /* the first step's own error will surface the problem */ }
  }

  let failed = false;
  let status: "pass" | "fail" = "pass";
  try {
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]!;
      const base = { index: i, action: step.action, target: step.target };
      if (failed) {
        results.push({ ...base, status: "skipped" });
      } else if (step.viewport && step.viewport !== o.viewport) {
        // Step is scoped to the other viewport (Desktop:/Mobile: section): skip here, keep going.
        results.push({ ...base, status: "skipped", detail: `skipped — ${step.viewport === "desktop" ? "Desktop" : "Mobile"}-only step` });
      } else if (step.condition && !(await evalCondition(page, step.condition).catch(() => true))) {
        // Precondition from an "If …" instruction wasn't met: skip this step, keep going.
        results.push({ ...base, status: "skipped", detail: `skipped — ${describeCond(step.condition)} was false` });
      } else {
        const t0 = Date.now();
        let el: Locator | undefined;
        let ok = false;
        let attempts = 0;
        let lastErr: unknown;
        const maxRetries = o.stepRetries ?? STEP_RETRIES;
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          attempts = attempt + 1;
          try {
            // Before a retry, clear overlays/menus and let the page settle — most flakiness is transient.
            if (attempt > 0) { await dismissOverlays(page); await closeOpenMenus(page); await settle(page); }
            el = await runStep(page, step, o.baseUrl);
            ok = true;
            break;
          } catch (e) { lastErr = e; }
        }
        if (ok) {
          const screenshot = o.onShot ? await o.onShot(o.viewport, i, await shot(page, el)).catch(() => undefined) : undefined;
          results.push({ ...base, status: "pass", ms: Date.now() - t0, screenshot, ...(attempts > 1 ? { detail: `passed on attempt ${attempts}` } : {}) });
        } else {
          failed = true;
          const screenshot = o.onShot ? await o.onShot(o.viewport, i, await shot(page)).catch(() => undefined) : undefined;
          results.push({ ...base, status: "fail", ms: Date.now() - t0, detail: `${firstLine((lastErr as Error).message)} (after ${attempts} attempts)`, screenshot });
        }
      }
      if (o.onStep) await o.onStep(i + 1, steps.length);
    }
    status = failed ? "fail" : "pass";
  } finally {
    await context.close();
  }
  let video: string | undefined;
  if (rec) {
    const keep = status === "fail" || o.videoMode === "always";
    try {
      if (keep && o.onVideo) { const p = await rec.path(); video = await o.onVideo(o.viewport, p); }
      else { await rec.delete(); }
    } catch { /* recording is best-effort */ }
  }
  return { status, steps: results, consoleErrors, ...(video ? { video } : {}) };
}
