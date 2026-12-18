import type { Browser } from "playwright";
import { newContext } from "./browser-shim";
import type { AddedPage, CheckCategory, FindingInput, Platform } from "@mattertest/core";
import { axeFindings } from "./a11y";
import { crawl, type CrawledPage, fetchText, normaliseUrl, pagePriority } from "./crawl";
import { checkUrls, linkFindings, RateLimiter } from "./links";
import { detectPlatform } from "./platform";
import { packFor, type PackPage } from "./packs";
import { startLighthouse, type LighthouseRunner } from "./lighthouse";
import { DEFAULT_BUDGETS, instrumentContext, measureInteraction, measurePage, perfFindings, type PerfBudgets, type PerfMetrics, type Throttle } from "./performance";
import { BROWSERS, runVisualChecks, visualFindings, type BrowserName, type VisualCapture, type VisualOptions, type ViewportName, VIEWPORTS } from "./visual";
import { securityHeaderFindings, cookieFindings, EXPOSED_FILE_PROBES } from "./security";
import { extractSeoFacts, seoPageFindings, seoSiteFindings } from "./seo";
import { fetchHead, keyPageFindings, loadAddedPages, type FetchHead, type KeyPage } from "./key-pages";

export interface SiteCheckOptions {
  baseUrl: string;
  categories: CheckCategory[];
  maxPages: number;
  concurrency?: number;
  delayMs?: number;
  userAgent?: string;
  /** axe tags for the accessibility scan; defaults to WCAG 2.2 AA. */
  wcagTags?: string[];
  /** Playwright storageState for a signed-in crawl + checks. Omitted = anonymous (default). */
  storageState?: import("playwright").BrowserContextOptions["storageState"];
  respectRobots?: boolean;
  /**
   * Pages the project added (label and path). Accessibility, performance, security and visual checks test only these
   * when there are any; otherwise the usual pages (homepage, login, search results, product listing and detail, cart,
   * checkout, contact us, blog listing and a blog post), found from the crawl. SEO, links, the crawl and the platform
   * pack cover every page either way.
   */
  addedPages?: AddedPage[];
  /** For tests: how pages the crawl didn't reach are loaded. */
  fetchHead?: FetchHead;
  /** Throttling for performance runs. Default "mobile" (same as PageSpeed Insights mobile). */
  perfThrottle?: Throttle;
  /** "lighthouse" (default) matches PageSpeed Insights; falls back to "browser" if Lighthouse cannot run. */
  perfEngine?: "lighthouse" | "browser";
  /** Time one harmless click per sampled page (lab stand-in for INP). Default true. */
  perfInteraction?: boolean;
  perfBudgets?: Partial<PerfBudgets>;
  /** Visual + cross-browser settings. Without a store, only the cross-browser checks run (no screenshot diffs). */
  visual?: Pick<VisualOptions, "browsers" | "viewports" | "store" | "mask" | "failRatio" | "threshold" | "maxHeight">;
  onProgress?: (msg: string) => void;
  /** Where the check is, for a progress bar. Called at each step and for each page or screenshot within one. */
  onStep?: (s: SiteCheckStep) => void;
}

/**
 * Progress through a site check, in rough seconds of work: done out of total, and the step under way with how long
 * it usually takes, so a progress bar can move smoothly within it. The total firms up once the key pages are known.
 */
export type SiteCheckStep = { label: string; done: number; total: number; stepWeight: number; expectSec: number };

export interface SiteCheckResult {
  platform: Platform;
  platformEvidence: string[];
  pages: Omit<CrawledPage, "html">[];
  templates: Record<string, number>;
  /** The pages accessibility, speed, security and screenshots tested, and any that weren't found or didn't load. */
  keyPages: Omit<KeyPage, "headers">[];
  /** The usual pages found this time that weren't tested (the project has added pages of its own): offered to add. */
  suggestedPages: Omit<KeyPage, "headers">[];
  /** Lab performance metrics, one entry per measured page. */
  perf: (PerfMetrics & { template: string })[];
  /** Visual captures, one per page x browser x viewport. Null when the visual category was not run. */
  visual: { browsers: BrowserName[]; viewports: ViewportName[]; captures: VisualCapture[]; skippedBrowsers: { browser: BrowserName; reason: string }[] } | null;
  findings: FindingInput[];
}

/** Rough template guess from the URL shape, so expensive checks can sample one page per template. */
export function guessTemplate(url: string, platform: Platform): string {
  const p = new URL(url).pathname;
  if (p === "/" || p === "") return "home";
  if (/\/(cart|basket)/i.test(p)) return "cart";
  if (/\/(checkout)/i.test(p)) return "checkout";
  if (/\/(account|login|register)/i.test(p)) return "account";
  if (/\/(search)/i.test(p)) return "search";
  if (/\/(blog|news|articles?)\//i.test(p)) return "blog";
  if (platform === "shopify") {
    if (/\/products\//.test(p)) return "pdp";
    if (/\/collections\//.test(p)) return "plp";
  }
  if (/\/(products?|p)\//i.test(p)) return "pdp";
  if (/\/(categor(y|ies)|c|collections?|shop)\//i.test(p)) return "plp";
  const depth = p.split("/").filter(Boolean).length;
  return depth <= 1 ? "landing" : `depth-${depth}`;
}

export async function runSiteCheck(browser: Browser, o: SiteCheckOptions): Promise<SiteCheckResult> {
  const ua = o.userAgent ?? "MatterTestBot/0.1 (+internal QA crawler)";
  const want = new Set(o.categories);
  const log = o.onProgress ?? (() => undefined);
  const findings: FindingInput[] = [];

  // Rough seconds each step takes, for the progress bar. Key page steps assume ten pages until the crawl says.
  const needsKeyPages = ["security", "accessibility", "performance", "visual"].some((c) => want.has(c as CheckCategory));
  const shotsPerPage = (o.visual?.browsers ?? BROWSERS).length * (o.visual?.viewports ?? Object.keys(VIEWPORTS)).length;
  const estimate = (keyPageCount: number): Record<string, number> => ({
    // About 1.7s a page at the default four at a time and 250ms delay (SketchingNow, 200 pages: 5m 40s).
    crawl: Math.max(10, o.maxPages * 1.7),
    keys: needsKeyPages ? 10 : 0,
    links: want.has("links") ? 30 : 0,
    seo: want.has("seo") ? 3 : 0,
    security: want.has("security") ? 15 : 0,
    accessibility: want.has("accessibility") ? 6 * keyPageCount : 0,
    performance: want.has("performance") ? 35 * keyPageCount : 0,
    platform: want.has("platform") ? 5 : 0,
    visual: want.has("visual") ? 4 * shotsPerPage * keyPageCount : 0,
  });
  let est = estimate(10);
  let doneSec = 0;
  const totalSec = () => Object.values(est).reduce((a, b) => a + b, 0);
  const step = (key: string, label: string, i = 0, n = 1) => {
    const w = est[key] ?? 0;
    o.onStep?.({ label, done: doneSec + (w * i) / Math.max(1, n), total: totalSec(), stepWeight: w / Math.max(1, n), expectSec: w / Math.max(1, n) });
  };
  const stepDone = (key: string) => void (doneSec += est[key] ?? 0);

  log(`crawling ${o.baseUrl} (max ${o.maxPages} pages)`);
  step("crawl", "Crawling the site");
  const crawlLimiter = new RateLimiter(o.delayMs ?? 250, Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
  const crawled = await crawl(browser, o.baseUrl, {
    limiter: crawlLimiter,
    maxPages: o.maxPages,
    concurrency: o.concurrency ?? 4,
    delayMs: o.delayMs ?? 250,
    userAgent: ua,
    respectRobots: o.respectRobots ?? true,
    storageState: o.storageState,
    onPage: (() => {
      let n = 0;
      return () => step("crawl", `Crawling the site: ${++n} of up to ${o.maxPages} pages`, Math.min(n, o.maxPages), o.maxPages);
    })(),
  });
  stepDone("crawl");
  // Pages behind a bot-protection challenge are not the site: keep them out of every check.
  const blocked = crawled.filter((p) => p.blocked);
  const pages = crawled.filter((p) => !p.blocked);
  log(`crawled ${crawled.length} pages${blocked.length ? ` (${blocked.length} blocked by bot protection)` : ""}`);
  if (blocked.length)
    findings.push({
      category: "crawl",
      rule: "crawl.bot-protection",
      severity: "info",
      title: `${blocked.length} page${blocked.length === 1 ? "" : "s"} not checked: blocked by bot protection`,
      url: blocked[0]!.url,
      detail: "The site served a \"verify you are human\" challenge (e.g. Cloudflare) instead of the page. We do not try to get past these. Ask the site owner to allowlist the MatterTest crawler (user agent or IP) so scheduled checks can see every page.",
      evidence: { count: blocked.length, examples: blocked.slice(0, 20).map((p) => p.url) },
    });

  // The crawl order is not guaranteed (sitemap seeds, concurrency), so find the home page explicitly.
  const baseNorm = normaliseUrl(o.baseUrl, o.baseUrl);
  const home = pages.find((p) => p.url === baseNorm && p.html) ?? pages.find((p) => p.html && !p.error && (p.status ?? 0) < 400) ?? pages[0];
  const { platform, evidence } = home ? detectPlatform(home.html, home.headers) : { platform: "custom" as Platform, evidence: [] };

  const pack = packFor(platform);
  const templateOf = new Map<string, string>();
  const templates: Record<string, number> = {};
  for (const p of pages) {
    // Platform markup (e.g. Stencil page_type) beats URL shape when the pack can read it.
    const t = (p.html && pack?.templateOf?.(p.html)) || guessTemplate(p.url, platform);
    templateOf.set(p.url, t);
    templates[t] = (templates[t] ?? 0) + 1;
  }

  const healthy = pages.filter((p) => p.html && !p.error && (p.status ?? 0) < 400);
  // The key pages for the checks that are slow or need a browser: always the homepage, plus any the project added.
  // No usual-page auto-discovery — the project defines the list. Each URL once (a setting can point two at one page).
  if (needsKeyPages) step("keys", (o.addedPages?.length ?? 0) > 0 ? "Loading the added key pages" : "Preparing the key pages");
  const head = o.fetchHead ?? fetchHead(ua);
  const added = o.addedPages ?? [];
  const homeKey: KeyPage | null = home ? { id: "home", label: "Homepage", url: home.url, source: "crawl", status: home.status ?? undefined, headers: home.headers } : null;
  const addedKeyPages = needsKeyPages && added.length ? await loadAddedPages(added, { baseUrl: o.baseUrl, pages: healthy, fetchHead: head }) : [];
  const keyPages = !needsKeyPages ? [] : [...(homeKey ? [homeKey] : []), ...addedKeyPages];
  const suggestedPages: KeyPage[] = [];
  const targets = keyPages
    .filter((k): k is KeyPage & { url: string } => !!k.url && (k.status ?? 200) < 400)
    .filter((k, i, all) => all.findIndex((x) => x.url === k.url) === i)
    // Order only: common e-commerce and blog page types first, so the slow per-page checks (performance,
    // accessibility, security, screenshots) cover what matters first even if a run is cut short.
    .sort((a, b) => pagePriority(new URL(a.url).pathname) - pagePriority(new URL(b.url).pathname));
  stepDone("keys");
  // Now the key pages are known, so is the size of the per-page steps.
  est = estimate(targets.length);
  if (needsKeyPages) {
    log(`key pages: ${targets.map((k) => k.label).join(", ") || "none"}${keyPages.some((k) => !k.url) ? ` (not found: ${keyPages.filter((k) => !k.url).map((k) => k.label).join(", ")})` : ""}`);
    findings.push(...keyPageFindings(keyPages, o.baseUrl));
  }

  if (want.has("crawl")) {
    for (const p of pages) {
      if (p.error) findings.push({ category: "crawl", rule: "crawl.page-error", severity: "high", title: "Page failed to load", url: p.url, detail: p.error });
      else if (p.status === 429) findings.push({ category: "crawl", rule: "crawl.rate-limited", severity: "info", title: "Page not checked: the site asked us to slow down (429)", url: p.url });
      else if (p.status && p.status >= 400) findings.push({ category: "crawl", rule: `crawl.status-${p.status}`, severity: p.status >= 500 ? "high" : "medium", title: `Page returned ${p.status}`, url: p.url });
    }
  }

  if (want.has("links")) {
    const crawled = new Set(pages.map((p) => p.url));
    const linkRefs = new Map<string, Set<string>>();
    const imgRefs = new Map<string, Set<string>>();
    const base = new URL(o.baseUrl);
    for (const p of pages) {
      for (const l of p.links) {
        const n = normaliseUrl(l, p.url);
        if (!n || crawled.has(n) || new URL(n).host !== base.host) continue;
        linkRefs.set(n, (linkRefs.get(n) ?? new Set()).add(p.url));
      }
      for (const i of p.images) {
        const n = normaliseUrl(i, p.url);
        if (n) imgRefs.set(n, (imgRefs.get(n) ?? new Set()).add(p.url));
      }
    }
    // Crawled pages already have a status; only fetch what the crawler did not visit.
    log(`checking ${linkRefs.size} uncrawled links and ${imgRefs.size} images`);
    step("links", `Checking ${linkRefs.size + Math.min(imgRefs.size, 2000)} links and images`);
    // One limiter for links and images: if the site rate-limits us, both slow down, and both stop together.
    // Start at the pace the crawl settled on: if the site pushed back during the crawl, don't hammer it now.
    const limiter = new RateLimiter(Math.max(150, crawlLimiter.delayMs));
    // Most-linked first (menus, footers, shared banners): if the budget runs out, what is left is the long tail.
    const byReach = (m: Map<string, Set<string>>) => [...m.keys()].sort((a, b) => m.get(b)!.size - m.get(a)!.size);
    findings.push(...linkFindings(await checkUrls(byReach(linkRefs), ua, { limiter }), linkRefs, "link"));
    findings.push(...linkFindings(await checkUrls(byReach(imgRefs).slice(0, 2000), ua, { limiter }), imgRefs, "image"));
    if (limiter.tripped) log(`link checks stopped early (${limiter.tripped}); the rest are reported as not verified`);
    stepDone("links");
  }

  if (want.has("seo")) {
    // Titles and descriptions matter on every page, and the crawl already has each page's HTML: check them all.
    const seoPages = healthy;
    log(`SEO on ${seoPages.length} pages`);
    step("seo", `Checking SEO on ${seoPages.length} ${seoPages.length === 1 ? "page" : "pages"}`);
    const facts = seoPages.map((p) => extractSeoFacts(p.url, p.html));
    for (const f of facts) findings.push(...seoPageFindings(f));
    findings.push(...seoSiteFindings(facts));
    stepDone("seo");
  }

  if (want.has("security") && home) {
    // Headers can differ by page (e.g. checkout behind a different server rule), so check each key page.
    const secPages = targets.filter((k) => k.headers).map((k) => ({ url: k.url, headers: k.headers! }));
    if (!secPages.some((p) => p.url === home.url)) secPages.unshift({ url: home.url, headers: home.headers });
    log(`security headers on ${secPages.length} pages`);
    step("security", "Checking security headers and cookies");
    for (const p of secPages) findings.push(...securityHeaderFindings(p.url, p.headers));
    const ctx = await newContext(browser, { userAgent: ua, storageState: o.storageState });
    const pg = await ctx.newPage();
    await pg.goto(home.url, { waitUntil: "domcontentloaded" }).catch(() => undefined);
    const cookies = await ctx.cookies();
    findings.push(...cookieFindings(home.url, cookies.map((c) => ({ name: c.name, secure: c.secure, httpOnly: c.httpOnly, sameSite: c.sameSite }))));
    await ctx.close();
    for (const probe of EXPOSED_FILE_PROBES) {
      const url = new URL(probe.path, o.baseUrl).toString();
      try {
        const res = await fetch(url, { headers: { "user-agent": ua }, redirect: "manual", signal: AbortSignal.timeout(8_000) });
        if (res.status === 200 && probe.looksLike.test((await res.text()).slice(0, 5000)))
          findings.push({ category: "security", rule: "security.exposed-file", severity: probe.severity, title: `Publicly readable: ${probe.path}`, url, selector: probe.path });
      } catch {
        /* unreachable is fine */
      }
    }
    stepDone("security");
  }

  if (want.has("accessibility")) {
    const sample = targets;
    log(`axe scan on ${sample.length} pages (WCAG 2.2 AA)`);
    const ctx = await newContext(browser, { userAgent: ua, storageState: o.storageState });
    const pg = await ctx.newPage();
    for (const [i, p] of sample.entries()) {
      step("accessibility", `Accessibility: ${p.label} (${i + 1} of ${sample.length})`, i, sample.length);
      try {
        await pg.goto(p.url, { waitUntil: "load", timeout: 30_000 });
        findings.push(...(await axeFindings(pg, o.wcagTags)));
      } catch (e) {
        log(`axe failed on ${p.url}: ${(e as Error).message}`);
      }
    }
    await ctx.close();
    stepDone("accessibility");
  }

  const perf: SiteCheckResult["perf"] = [];
  if (want.has("performance")) {
    const throttle = o.perfThrottle ?? "mobile";
    const budgets = { ...DEFAULT_BUDGETS, ...o.perfBudgets };
    const sample = targets;
    let lh: LighthouseRunner | undefined;
    if ((o.perfEngine ?? "lighthouse") === "lighthouse") {
      try {
        lh = await startLighthouse();
      } catch (e) {
        log(`Lighthouse unavailable, using in-browser measurement: ${(e as Error).message}`);
      }
    }
    log(`performance on ${sample.length} pages (${lh ? "Lighthouse" : "browser"}, throttle: ${throttle})`);
    try {
      for (const [i, p] of sample.entries()) {
        step("performance", `Speed: ${p.label} (${i + 1} of ${sample.length})`, i, sample.length);
        const template = p.source === "setting" ? p.label : p.id;
        // Fresh context per page: cold cache, like a first visit.
        const ctx = await newContext(browser, { userAgent: ua, storageState: o.storageState, viewport: throttle === "mobile" ? { width: 412, height: 823 } : undefined });
        try {
          let m: PerfMetrics | undefined;
          if (lh) {
            try {
              m = await lh.run(p.url, throttle);
            } catch (e) {
              log(`Lighthouse failed on ${p.url}, falling back: ${(e as Error).message}`);
            }
          }
          if (!m) {
            await instrumentContext(ctx);
            m = await measurePage(ctx, p.url, { throttle });
          }
          if (o.perfInteraction ?? true) {
            m.interaction = await measureInteraction(ctx, p.url, template, { throttle }).catch((e: Error) => {
              log(`interaction failed on ${p.url}: ${e.message}`);
              return null;
            });
          }
          perf.push({ ...m, template });
          findings.push(...perfFindings(m, budgets, throttle));
        } catch (e) {
          log(`performance failed on ${p.url}: ${(e as Error).message}`);
        } finally {
          await ctx.close();
        }
      }
    } finally {
      await lh?.close();
    }
    stepDone("performance");
  }

  if (want.has("platform") && pack) {
    log(`${platform} pack`);
    step("platform", "Running the platform checks");
    const ctx = { baseUrl: o.baseUrl, robotsTxt: await fetchText(new URL("/robots.txt", o.baseUrl).toString(), ua) };
    const packPages: PackPage[] = pages.map((p) => ({ url: p.url, status: p.status, headers: p.headers, html: p.html, template: templateOf.get(p.url) ?? "unknown" }));
    for (const p of packPages) findings.push(...pack.pageFindings(p, ctx));
    findings.push(...pack.siteFindings(packPages, ctx));
    if (pack.probe) {
      const get = async (path: string) => {
        try {
          const res = await fetch(new URL(path, o.baseUrl), { headers: { "user-agent": ua }, redirect: "manual", signal: AbortSignal.timeout(8_000) });
          const text = await res.text();
          return { status: res.status, body: text.slice(0, 100_000), headers: Object.fromEntries(res.headers) };
        } catch {
          return null;
        }
      };
      findings.push(...(await pack.probe(ctx, get)));
    }
    stepDone("platform");
  }

  let visual: SiteCheckResult["visual"] = null;
  if (want.has("visual")) {
    const v = o.visual ?? {};
    const browsers = v.browsers ?? [...BROWSERS];
    const viewports = v.viewports ?? (Object.keys(VIEWPORTS) as ViewportName[]);
    const sample = targets.map((k) => ({ url: k.url, template: k.source === "setting" ? k.label : k.id }));
    log(`visual: ${sample.length} pages x ${browsers.length} browsers x ${viewports.length} viewports${v.store ? "" : " (no baseline store: cross-browser checks only)"}`);
    const r = await runVisualChecks(sample, {
      ...v,
      browsers,
      viewports,
      chromium: browser,
      userAgent: ua,
      onProgress: log,
      onCapture: (n, total, what) => step("visual", `Screenshots: ${what} (${n + 1} of ${total})`, n, total),
    });
    const tested = browsers.filter((b) => !r.skippedBrowsers.some((s) => s.browser === b));
    visual = { browsers: tested, viewports, captures: r.captures, skippedBrowsers: r.skippedBrowsers };
    findings.push(...visualFindings(r.captures, tested));
  }

  return {
    platform,
    platformEvidence: evidence,
    pages: crawled.map(({ html: _html, ...rest }) => rest),
    templates,
    keyPages: keyPages.map(({ headers: _headers, ...k }) => k),
    suggestedPages: suggestedPages.map(({ headers: _headers, ...k }) => k),
    perf,
    visual,
    findings,
  };
}
