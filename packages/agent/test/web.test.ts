import { describe, expect, it } from "vitest";
import { isPrivateAddress, webLink } from "@mattertest/core";
import { WebPageUnreadable, fetchWebPage, googleDocExport } from "../src/web";
import { readSource } from "../src/pipeline";

const anyHost = async () => {};

/** A fake fetch that answers by exact URL, recording what was asked for. */
function fakeFetch(routes: Record<string, () => Response>) {
  const calls: string[] = [];
  const f = (async (input: string | URL | Request) => {
    const url = String(input);
    calls.push(url);
    return routes[url]?.() ?? new Response("not found", { status: 404 });
  }) as typeof fetch;
  return { f, calls };
}
const html = (body: string, status = 200) => new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

const PAGE = `<!doctype html><html><head><title>Checkout v2 brief</title></head><body>
<nav><a href="/">Home</a><a href="/about">About us</a></nav>
<main><h1>Checkout v2</h1><h2>Promo codes</h2><p>Expired codes show an error with the expiry date.</p><ul><li>One code per order</li></ul></main>
<footer><p>© Northwind</p></footer></body></html>`;

describe("webLink", () => {
  it("keeps public links, without the #fragment", () => {
    expect(webLink(" https://northwind.example/brief#scope ")).toEqual({ url: "https://northwind.example/brief" });
  });
  it("sends Loom and Confluence links to their own types and refuses what can't be read", () => {
    expect(webLink("https://www.loom.com/share/0123456789abcdef0123456789abcdef")).toEqual({ error: expect.stringContaining("Loom video") });
    expect(webLink("https://acme.atlassian.net/wiki/spaces/D/pages/1/X")).toEqual({ error: expect.stringContaining("Confluence page") });
    expect(webLink("ftp://example.com/x")).toHaveProperty("error");
    expect(webLink("not a link")).toHaveProperty("error");
    expect(webLink("https://user:pw@example.com/")).toHaveProperty("error");
    expect(webLink("http://localhost:3000/")).toHaveProperty("error");
    expect(webLink("http://192.168.1.10/")).toHaveProperty("error");
  });
  it("knows which addresses aren't public", () => {
    for (const h of ["127.0.0.1", "10.2.3.4", "172.20.0.1", "169.254.169.254", "[::1]", "fd00::1", "::ffff:10.0.0.1", "db.internal"]) expect(isPrivateAddress(h)).toBe(true);
    for (const h of ["8.8.8.8", "172.32.0.1", "example.com", "2606:4700::1111"]) expect(isPrivateAddress(h)).toBe(false);
  });
});

describe("fetchWebPage", () => {
  it("reads the page's main content and title, leaving out its menus and footer", async () => {
    const { f } = fakeFetch({ "https://northwind.example/brief": () => html(PAGE) });
    const page = await fetchWebPage("https://northwind.example/brief", f, anyHost);
    expect(page.title).toBe("Checkout v2 brief");
    const text = page.blocks.map((b) => b.text).join("\n");
    expect(text).toContain("Expired codes show an error");
    expect(text).toContain("- One code per order");
    expect(text).not.toContain("About us");
    expect(text).not.toContain("Northwind");
    expect(page.blocks[0]!.headings).toEqual(["Checkout v2", "Promo codes"]);
  });

  it("follows redirects, checking each host", async () => {
    const seen: string[] = [];
    const { f } = fakeFetch({ "https://nw.example/b": () => redirect("https://northwind.example/brief"), "https://northwind.example/brief": () => html(PAGE) });
    const page = await fetchWebPage("https://nw.example/b", f, async (h) => void seen.push(h));
    expect(seen).toEqual(["nw.example", "northwind.example"]);
    expect(page.finalUrl).toBe("https://northwind.example/brief");
  });

  it("refuses a redirect to an address that isn't public", async () => {
    const { f, calls } = fakeFetch({ "https://nw.example/b": () => redirect("http://169.254.169.254/latest/meta-data") });
    const check = async (h: string) => {
      if (h.startsWith("169.")) throw new WebPageUnreadable("That address isn't on the public internet, so it can't be read.");
    };
    await expect(fetchWebPage("https://nw.example/b", f, check)).rejects.toThrow("public internet");
    expect(calls).toEqual(["https://nw.example/b"]);
  });

  it("reads a shared Google Doc through its export link", async () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    expect(googleDocExport(`https://docs.google.com/document/d/${id}/edit?usp=sharing`)).toBe(`https://docs.google.com/document/d/${id}/export?format=html`);
    const { f, calls } = fakeFetch({ [`https://docs.google.com/document/d/${id}/export?format=html`]: () => html("<html><head><title>Debras requirements</title></head><body><h1>Scope</h1><p>AU store only.</p></body></html>") });
    const page = await fetchWebPage(`https://docs.google.com/document/d/${id}/edit`, f, anyHost);
    expect(calls).toHaveLength(1);
    expect(page.title).toBe("Debras requirements");
    expect(page.blocks.map((b) => b.text)).toEqual(["AU store only."]);
  });

  it("says so when a Google Doc isn't shared, or a page needs a sign-in or is missing", async () => {
    const id = "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789";
    const doc = fakeFetch({ [`https://docs.google.com/document/d/${id}/export?format=html`]: () => redirect("https://accounts.google.com/ServiceLogin?continue=x") });
    await expect(fetchWebPage(`https://docs.google.com/document/d/${id}/edit`, doc.f, anyHost)).rejects.toThrow("Anyone with the link");
    const locked = fakeFetch({ "https://intranet.example/spec": () => html("no", 403) });
    await expect(fetchWebPage("https://intranet.example/spec", locked.f, anyHost)).rejects.toThrow("sign-in");
    const login = fakeFetch({ "https://app.example/spec": () => redirect("/login?next=/spec"), "https://app.example/login?next=/spec": () => html('<form><input type="password" name="p"></form>') });
    await expect(fetchWebPage("https://app.example/spec", login.f, anyHost)).rejects.toThrow("sign-in");
    const gone = fakeFetch({});
    await expect(fetchWebPage("https://northwind.example/old", gone.f, anyHost)).rejects.toThrow("404");
  });

  it("reads plain text, and refuses files that aren't documents", async () => {
    const txt = fakeFetch({ "https://n.example/notes.txt": () => new Response("# Notes\nShip to AU only.", { headers: { "content-type": "text/plain" } }) });
    expect((await fetchWebPage("https://n.example/notes.txt", txt.f, anyHost)).blocks.map((b) => b.text)).toEqual(["Ship to AU only."]);
    const zip = fakeFetch({ "https://n.example/a.zip": () => new Response("PK", { headers: { "content-type": "application/zip" } }) });
    await expect(fetchWebPage("https://n.example/a.zip", zip.f, anyHost)).rejects.toThrow("application/zip");
  });
});

describe("readSource for a web page", () => {
  it("chunks the page and keeps its title", async () => {
    const { f } = fakeFetch({ "https://northwind.example/brief": () => html(PAGE) });
    const { chunks, meta } = await readSource({ type: "url", link: "https://northwind.example/brief", checkHost: anyHost }, f);
    expect(meta.title).toBe("Checkout v2 brief");
    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks.map((c) => c.text).join(" ")).toContain("Expired codes");
  });
});
