import { lookup } from "node:dns/promises";
import { MAX_UPLOAD_BYTES, isPrivateAddress, webLink } from "@mattertest/core";
import { parseHtml, parseMarkdown, parsePdf, type Block } from "./parse";

/** Raised when a link can't be read as it stands (sign-in needed, not found, not a page); the message is for the team. */
export class WebPageUnreadable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebPageUnreadable";
  }
}

/** Checks a host before it's fetched; throws if it mustn't be. */
export type HostCheck = (host: string) => Promise<void>;

/** Refuse hosts that resolve to an address that isn't public, so a link can't reach the team's own network. */
export const publicHostOnly: HostCheck = async (host) => {
  if (isPrivateAddress(host)) throw new WebPageUnreadable("That address isn't on the public internet, so it can't be read.");
  let addrs: { address: string }[];
  try {
    addrs = await lookup(host.replace(/^\[|\]$/g, ""), { all: true });
  } catch {
    throw new WebPageUnreadable(`${host} couldn't be found. Check the link.`);
  }
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new WebPageUnreadable("That address isn't on the public internet, so it can't be read.");
};

/** A shared Google Doc's export link, which gives the document itself rather than the editor around it. */
export function googleDocExport(url: string): string | null {
  const u = new URL(url);
  if (u.hostname !== "docs.google.com") return null;
  const m = u.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([\w-]{20,})/);
  return m ? `https://docs.google.com/document/d/${m[1]}/export?format=html` : null;
}

const SIGN_IN = /(^|\.)accounts\.google\.com$|(^|\.)login\.microsoftonline\.com$|(^|\.)id\.atlassian\.com$/i;
const SIGN_IN_PATH = /\/(log-?in|sign-?in|auth|sso)(\/|$|\?)/i;
const MAX_REDIRECTS = 5;
const UA = "MatterTest/1.0 (+requirements reader)";

const titleOf = (html: string) => {
  const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const text = t?.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
  return text ? text.slice(0, 200) : undefined;
};

/** The page's main content: its <main> or <article> when it has one, without the site's menus, header and footer. */
function mainContent(html: string): string {
  const body = html.match(/<main\b[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<article\b[\s\S]*?<\/article>/i)?.[0] ?? html;
  return body.replace(/<(nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, "");
}

export type WebPage = { blocks: Block[]; title?: string; finalUrl: string; pages?: number };

/**
 * Read a public web page or shared Google Doc: follows up to five redirects, checking each host, and gives the
 * page's text as blocks. A page that asks for a sign-in, or isn't there, raises WebPageUnreadable.
 */
export async function fetchWebPage(link: string, f: typeof fetch = fetch, checkHost: HostCheck = publicHostOnly): Promise<WebPage> {
  const ok = webLink(link);
  if ("error" in ok) throw new WebPageUnreadable(ok.error);
  const doc = googleDocExport(ok.url);
  let url = doc ?? ok.url;
  let res: Response | undefined;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new WebPageUnreadable("The link redirects somewhere that isn't a web page.");
    if (SIGN_IN.test(u.hostname)) throw new WebPageUnreadable(doc ? "This Google Doc isn't shared publicly. Share it as “Anyone with the link”, or download it as PDF or Word and upload that." : "This page needs a sign-in. Save it as PDF and upload that instead.");
    await checkHost(u.hostname);
    try {
      res = await f(url, { redirect: "manual", headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml,text/plain,text/markdown,application/pdf;q=0.9,*/*;q=0.5" }, signal: AbortSignal.timeout(30_000) });
    } catch {
      throw new WebPageUnreadable("The page couldn't be loaded. Check the link, or try again later.");
    }
    const to = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!to) break;
    await res.body?.cancel().catch(() => undefined);
    url = new URL(to, url).toString();
    if (hop === MAX_REDIRECTS) throw new WebPageUnreadable("The link redirects too many times.");
  }
  if (!res) throw new WebPageUnreadable("The page couldn't be loaded.");
  const finalUrl = url;
  if (res.status === 401 || res.status === 403) throw new WebPageUnreadable(doc ? "This Google Doc isn't shared publicly. Share it as “Anyone with the link”, or download it as PDF or Word and upload that." : "This page needs a sign-in, or blocks automated readers. Save it as PDF and upload that instead.");
  if (res.status === 404 || res.status === 410) throw new WebPageUnreadable("The page wasn't found (404). Check the link.");
  if (res.status >= 400) throw new WebPageUnreadable(`The site answered with an error (${res.status}). Try again later, or save the page as PDF and upload it.`);

  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_UPLOAD_BYTES) throw new WebPageUnreadable(`The page is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_UPLOAD_BYTES) throw new WebPageUnreadable(`The page is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`);
  const type = (res.headers.get("content-type") ?? "").toLowerCase();

  if (type.includes("application/pdf") || buf.subarray(0, 5).toString("latin1") === "%PDF-") {
    const { blocks, pages } = await parsePdf(new Uint8Array(buf));
    return { blocks, pages, finalUrl };
  }
  if (type.includes("text/plain") || type.includes("text/markdown")) {
    return { blocks: parseMarkdown(buf.toString("utf8")), finalUrl };
  }
  if (type.includes("html") || !type) {
    const html = buf.toString("utf8");
    if (!doc && SIGN_IN_PATH.test(new URL(finalUrl).pathname) && /<input[^>]+type=["']?password/i.test(html)) {
      throw new WebPageUnreadable("This page needs a sign-in. Save it as PDF and upload that instead.");
    }
    return { blocks: parseHtml(doc ? html : mainContent(html)), title: titleOf(html), finalUrl };
  }
  throw new WebPageUnreadable(`That link is a ${type.split(";")[0]} file, not a web page or document. Download it and upload it instead if it's a PDF, Word or Markdown file.`);
}
