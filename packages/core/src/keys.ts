/**
 * Plan codes and item keys, with no Node imports, so browser code can use them (`@mattertest/core/keys`); the rest of
 * core reads the filesystem.
 */

/** A test plan's code: TP01, TP02… */
export const planCode = (planNumber: number) => `TP${String(planNumber).padStart(2, "0")}`;
/** An item's ID as shown: its key within the test plan, prefixed with the plan's code (TP01-REQ-01, TP02-TC-004). */
export const planKey = (planNumber: number, key: string) => `${planCode(planNumber)}-${key}`;

/**
 * The usual pages a site check looks for. When a project has added no pages of its own, accessibility, speed,
 * security and screenshots test these, found from the crawl (SEO and link checks cover every crawled page); either
 * way, the ones found are offered as suggestions to add.
 */
export const KEY_PAGES = [
  { id: "home", label: "Homepage" },
  { id: "login", label: "Login" },
  { id: "search", label: "Search results" },
  { id: "plp", label: "Product listing" },
  { id: "pdp", label: "Product detail" },
  { id: "cart", label: "Cart" },
  { id: "checkout", label: "Checkout" },
  { id: "contact", label: "Contact us" },
  { id: "blog-list", label: "Blog listing" },
  { id: "blog-post", label: "Blog post" },
] as const;
export type KeyPageId = (typeof KEY_PAGES)[number]["id"];
export const KEY_PAGE_IDS = KEY_PAGES.map((p) => p.id) as KeyPageId[];
/**
 * A page a project added to test, e.g. { label: "Checkout", path: "/checkout" }. Kept as a path so it works on every
 * environment. When a project has any, only these are tested.
 */
export type AddedPage = { label: string; path: string };
export const MAX_ADDED_PAGES = 30;

/**
 * "https://shop.com/account/login?x=1", "shop.com/cart" or "/cart" to a path with its query ("/account/login?x=1").
 * Null when it isn't a usable path.
 */
export function keyPagePath(input: string): string | null {
  const s = input.trim();
  if (!s) return null;
  try {
    const u = /^https?:\/\//i.test(s) ? new URL(s) : s.startsWith("/") ? new URL(s, "https://x.invalid") : new URL(`https://${s}`);
    if (!/^https?:$/.test(u.protocol)) return null;
    return `${u.pathname || "/"}${u.search}`;
  } catch {
    return null;
  }
}
