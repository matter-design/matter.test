import * as cheerio from "cheerio";
import { KEY_PAGES, type AddedPage, type FindingInput, type KeyPageId, type Platform } from "@mattertest/core";
import { normaliseUrl, type CrawledPage } from "./crawl";

/**
 * The pages accessibility, speed, security and screenshots test. A project's added pages, when it has any; otherwise
 * the usual pages (homepage, login, search results, product listing and detail, cart, checkout, contact us, blog
 * listing, a blog post), each found from the crawl by page type or else at the platform's usual address (Shopify's
 * /account/login, BigCommerce's /cart.php…), which is only used if it really loads.
 */
export interface KeyPage {
  /** A usual page's id (pdp, cart…), or "added-1", "added-2"… for an added page. */
  id: string;
  label: string;
  /** What gets tested; null when the page wasn't found. */
  url: string | null;
  /** "setting": a page the project added. "crawl": a crawled page of that type. "platform": the platform's usual address. */
  source: "setting" | "crawl" | "platform" | null;
  status?: number;
  headers?: Record<string, string>;
  /** Where the address ended up, when it redirected (an empty cart's checkout often goes back to the cart). */
  redirectedTo?: string;
  /** Why it wasn't found or isn't quite what was asked for. */
  note?: string;
}

/** Platforms' usual addresses for pages a crawl often doesn't reach (login, cart, checkout) or can't (search). */
const USUAL: Partial<Record<Platform, Partial<Record<KeyPageId, string>>>> = {
  shopify: { login: "/account/login", search: "/search?q={q}", cart: "/cart", checkout: "/checkout", contact: "/pages/contact", "blog-list": "/blogs/news" },
  bigcommerce: { login: "/login.php", search: "/search.php?search_query={q}", cart: "/cart.php", checkout: "/checkout", contact: "/contact-us/", "blog-list": "/blog/" },
  wordpress: { login: "/my-account/", search: "/?s={q}", cart: "/cart/", checkout: "/checkout/", contact: "/contact/", "blog-list": "/blog/" },
  custom: { login: "/login", search: "/search?q={q}", cart: "/cart", checkout: "/checkout", contact: "/contact", "blog-list": "/blog" },
};

const depth = (url: string) => new URL(url).pathname.split("/").filter(Boolean).length;
const byShortPath = (a: CrawledPage, b: CrawledPage) => depth(a.url) - depth(b.url) || a.url.length - b.url.length;

/** A blog page's kind from the platform's markup: WordPress single-post, Shopify's article template, Stencil's blog_post. */
function blogKind(html: string): "post" | "list" | undefined {
  if (/\bsingle-post\b|\btemplate-article\b|"pageType"\s*:\s*"article"|stencilBootstrap\(\s*["']blog_post["']/.test(html)) return "post";
  if (/\btemplate-blog\b|"pageType"\s*:\s*"blog"|stencilBootstrap\(\s*["']blog["']|<body[^>]*class=["'][^"']*\bblog\b/.test(html)) return "list";
  return undefined;
}

/** A word to search for: the first real word of a product's name, so the results page has results. */
function searchTerm(pdp: CrawledPage | undefined): string {
  if (!pdp?.html) return "a";
  const $ = cheerio.load(pdp.html);
  const name = $("h1").first().text() || $("title").first().text();
  return name.replace(/\[[^\]]*\]/g, " ").match(/[A-Za-z]{3,}/)?.[0]?.toLowerCase() ?? "a";
}

export type FetchHead = (url: string) => Promise<{ status: number; url: string; headers: Record<string, string>; html: boolean } | null>;

/** Load a page that wasn't crawled: its status, headers and where it ended up. */
export function fetchHead(userAgent: string): FetchHead {
  return async (url) => {
    try {
      const res = await fetch(url, { headers: { "user-agent": userAgent, accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(15_000) });
      await res.body?.cancel().catch(() => undefined);
      return { status: res.status, url: res.url || url, headers: Object.fromEntries(res.headers), html: /html/i.test(res.headers.get("content-type") ?? "") };
    } catch {
      return null;
    }
  };
}

export async function findKeyPages(o: {
  baseUrl: string;
  platform: Platform;
  /** Crawled pages that loaded (no errors, not blocked). */
  pages: CrawledPage[];
  templateOf: Map<string, string>;
  home: CrawledPage | undefined;
  fetchHead: FetchHead;
}): Promise<KeyPage[]> {
  const ok = o.pages.filter((p) => p.html && !p.error && (p.status ?? 0) < 400);
  const ofType = (t: string) => ok.filter((p) => o.templateOf.get(p.url) === t).sort(byShortPath);
  const blogs = ofType("blog");
  const posts = blogs.filter((p) => blogKind(p.html) === "post");
  const lists = blogs.filter((p) => blogKind(p.html) === "list");
  const blogList = lists[0] ?? blogs.find((p) => !posts.includes(p) && blogs.some((q) => depth(q.url) > depth(p.url)));
  const blogPost = posts[0] ?? blogs.filter((p) => p !== blogList && (!blogList || depth(p.url) > depth(blogList.url)))[0];
  const login = ofType("account").find((p) => /log-?in|sign-?in|my-account/i.test(new URL(p.url).pathname)) ?? ofType("account")[0];
  const fromCrawl: Partial<Record<KeyPageId, CrawledPage | undefined>> = {
    home: o.home,
    login,
    search: ofType("search")[0],
    plp: ofType("plp")[0],
    pdp: ofType("pdp")[0],
    cart: ofType("cart")[0],
    checkout: ofType("checkout")[0],
    contact: ok.filter((p) => /contact/i.test(new URL(p.url).pathname)).sort(byShortPath)[0],
    "blog-list": blogList,
    "blog-post": blogPost,
  };
  const term = searchTerm(fromCrawl.pdp);
  const abs = (path: string) => normaliseUrl(new URL(path, o.baseUrl).toString(), o.baseUrl) ?? new URL(path, o.baseUrl).toString();
  const samePage = (a: string, b: string) => {
    const x = new URL(normaliseUrl(a, a) ?? a), y = new URL(normaliseUrl(b, b) ?? b);
    return x.host === y.host && x.pathname.replace(/\/+$/, "") === y.pathname.replace(/\/+$/, "") && x.search === y.search;
  };

  const out: KeyPage[] = [];
  for (const { id, label } of KEY_PAGES) {
    const crawled = fromCrawl[id];
    if (crawled) {
      out.push({ id, label, url: crawled.url, source: "crawl", status: crawled.status ?? undefined, headers: crawled.headers });
      continue;
    }
    const usual = (USUAL[o.platform] ?? USUAL.custom)![id];
    if (usual) {
      const url = abs(usual.replace("{q}", encodeURIComponent(term)));
      const r = await o.fetchHead(url);
      // Only if it really is that page: a redirect elsewhere (checkout to the cart, login to the home page) doesn't count.
      if (r && r.status < 400 && r.html && samePage(r.url, url)) {
        out.push({ id, label, url, source: "platform", status: r.status, headers: r.headers });
        continue;
      }
      const why = !r ? "couldn't be loaded" : r.status >= 400 ? `returned ${r.status}` : !samePage(r.url, url) ? `redirects to ${new URL(r.url).pathname}` : "isn't a web page";
      out.push({ id, label, url: null, source: null, note: `Not found in the crawl; ${new URL(url).pathname} ${why}.` });
      continue;
    }
    out.push({ id, label, url: null, source: null, note: "Not found in the crawl." });
  }
  return out;
}

/**
 * Load the pages a project added: crawled ones as crawled, the rest fetched for their status, headers and where they
 * end up. A page that doesn't load stays in the list with a note, so it's reported rather than silently skipped.
 */
export async function loadAddedPages(added: AddedPage[], o: { baseUrl: string; pages: CrawledPage[]; fetchHead: FetchHead }): Promise<KeyPage[]> {
  const crawledByUrl = new Map(o.pages.map((p) => [p.url, p]));
  const out: KeyPage[] = [];
  for (const [i, a] of added.entries()) {
    const raw = new URL(a.path, o.baseUrl).toString();
    const url = normaliseUrl(raw, o.baseUrl) ?? raw;
    const label = a.label.trim() || a.path;
    const id = `added-${i + 1}`;
    const crawled = crawledByUrl.get(url);
    if (crawled && !crawled.error) {
      out.push({ id, label, url, source: "setting", status: crawled.status ?? undefined, headers: crawled.headers });
      continue;
    }
    const r = await o.fetchHead(url);
    const page: KeyPage = { id, label, url, source: "setting", status: r?.status, headers: r?.headers };
    if (!r) page.note = "Couldn't be loaded.";
    else if (r.status >= 400) page.note = `Returned ${r.status}.`;
    else if (new URL(r.url).pathname.replace(/\/+$/, "") !== new URL(url).pathname.replace(/\/+$/, "")) page.redirectedTo = r.url;
    out.push(page);
  }
  return out;
}

/** One low-priority note per key page that couldn't be found, pointing at the setting. */
export function keyPageFindings(keyPages: KeyPage[], baseUrl: string): FindingInput[] {
  return keyPages
    .filter((k) => !k.url || (k.status ?? 0) >= 400)
    .map((k) => ({
      category: "crawl" as const,
      rule: "crawl.key-page-missing",
      severity: "info" as const,
      title: k.url ? `${k.label} didn't load` : `${k.label} page not found`,
      url: k.url ?? baseUrl,
      selector: k.id,
      detail: k.source === "setting"
        ? `${k.note ?? ""} Check its address under Key pages in Site check settings.`.trim()
        : `${k.note ?? ""} Add it under Key pages in Site check settings so accessibility, speed, security and screenshots test it.`.trim(),
    }));
}
