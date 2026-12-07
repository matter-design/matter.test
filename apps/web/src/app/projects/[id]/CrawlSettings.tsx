"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { keyPagePath, MAX_ADDED_PAGES, type AddedPage } from "@mattertest/core/keys";
import { saveCrawlPages, saveCrawlSettings, type CrawlSettingsState } from "@/app/actions";
import { CRAWL_PAGES } from "@/lib/environments";
import { pageType, pageTypeRank, timeAgo } from "@/lib/format";

const PlusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
);
const MinusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14" /></svg>
);
/** Fired on window when the key pages have unsaved changes, so "Run site check" can say so. */
export const SETTINGS_DIRTY_EVENT = "mattertest:settings-dirty";

const pathOf = (url: string) => {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return url;
  }
};

const iconButton: React.CSSProperties = { width: 44, height: 44, padding: 0, flex: "none" };

type Row = { key: number; label: string; path: string };
/** A row as it would be saved: a full address cut to its path; a row with no label uses its path. */
const asSaved = (r: Row): AddedPage | null => {
  const path = keyPagePath(r.path);
  return path ? { label: r.label.trim() || path, path } : r.label.trim() ? { label: r.label.trim(), path: r.path.trim() } : null;
};

/**
 * The project's site check settings: how many pages to crawl, and the pages accessibility, speed, security and
 * screenshots test. The homepage is always tested; the project defines any other key pages here.
 */
export function CrawlSettings({ projectId, crawlMaxPages, addedPages, crawledPages, lastCheckAt, pagesCrawled }: {
  projectId: string;
  crawlMaxPages: number;
  addedPages: AddedPage[];
  crawledPages: { url: string; status: number | null; depth: number; finalUrl: string | null; redirectStatus: number | null }[];
  lastCheckAt: Date | null;
  pagesCrawled: number | null;
}) {
  const [state, action, pending] = useActionState<CrawlSettingsState, FormData>(saveCrawlSettings, {});
  const [value, setValue] = useState(String(crawlMaxPages));
  const nextKey = useRef(addedPages.length);
  const [rows, setRows] = useState<Row[]>(() => addedPages.map((p, i) => ({ key: i, label: p.label, path: p.path })));
  const [focusKey, setFocusKey] = useState<number | null>(null);

  const saved = rows.map(asSaved).filter((p): p is AddedPage => !!p);
  // Compared field by field: the database hands the pages back with their keys in its own order.
  const same = saved.length === addedPages.length && saved.every((p, i) => p.label === addedPages[i]!.label && p.path === addedPages[i]!.path);
  const dirty = !same;

  // Save "Pages to crawl" a moment after it's changed, or as soon as the field loses focus, so a check never runs
  // with a number that's only on screen.
  const lastSaved = useRef(String(crawlMaxPages));
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [pages, setPages] = useState<{ status: "idle" | "saving" | "saved" | "error"; message?: string }>({ status: "idle" });
  const savePages = (v: string) => {
    clearTimeout(timer.current);
    if (v.trim() === lastSaved.current) return;
    setPages({ status: "saving" });
    saveCrawlPages(projectId, v.trim()).then(
      (r) => {
        if (r.error) return setPages({ status: "error", message: r.error });
        lastSaved.current = String(r.saved);
        setPages({ status: "saved", message: `Saved. The next check crawls up to ${r.saved} ${r.saved === 1 ? "page" : "pages"}.` });
      },
      () => setPages({ status: "error", message: "Couldn't save. Try again." }),
    );
  };
  useEffect(() => {
    if (value.trim() === lastSaved.current) return;
    timer.current = setTimeout(() => savePages(value), 700);
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when the typed number changes
  }, [value]);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(SETTINGS_DIRTY_EVENT, { detail: dirty }));
  }, [dirty]);
  useEffect(() => () => void window.dispatchEvent(new CustomEvent(SETTINGS_DIRTY_EVENT, { detail: false })), []);
  const pagesError = pages.status === "error" ? pages.message : state.error;
  const full = rows.length >= MAX_ADDED_PAGES;

  const addRow = (page?: { label: string; path: string }) => {
    const key = nextKey.current++;
    setRows((r) => [...r, { key, label: page?.label ?? "", path: page?.path ?? "" }]);
    if (!page) setFocusKey(key);
  };
  const removeRow = (key: number) => setRows((r) => r.filter((x) => x.key !== key));
  const update = (key: number, field: "label" | "path", v: string) => setRows((r) => r.map((x) => (x.key === key ? { ...x, [field]: v } : x)));

  // Pages the last crawl checked, offered to add as key pages (each path once, successful pages, not already listed).
  const inList = new Set(rows.map((r) => keyPagePath(r.path)).filter(Boolean));
  const candidates = crawledPages
    .filter((p) => (p.status ?? 0) < 400)
    .map((p) => ({ path: pathOf(p.finalUrl ?? p.url), type: pageType(p.finalUrl ?? p.url), rank: pageTypeRank(p.finalUrl ?? p.url) }))
    .filter((p, i, all) => all.findIndex((q) => q.path === p.path) === i)
    .filter((p) => !inList.has(p.path))
    .sort((a, b) => a.rank - b.rank || a.path.localeCompare(b.path));
  const pickable = candidates.slice(0, 60);
  const hiddenCount = candidates.length - pickable.length;

  return (
    <section className="panel" id="site-check-settings" style={{ scrollMarginTop: 20 }}>
      <div className="section-head">
        <h2 style={{ fontSize: 16 }}>Site check settings</h2>
        {lastCheckAt && <span className="small muted">Last check: {timeAgo(lastCheckAt)}</span>}
      </div>
      <form action={action} className="stack" style={{ gap: 18 }}>
        <input type="hidden" name="projectId" value={projectId} />
        <div className="stack" style={{ gap: 6 }}>
          <label htmlFor="cs-pages" style={{ fontWeight: 600 }}>Pages to crawl</label>
          <input
            id="cs-pages"
            name="crawlMaxPages"
            type="number"
            inputMode="numeric"
            className="input"
            style={{ width: 120 }}
            min={CRAWL_PAGES.min}
            max={CRAWL_PAGES.max}
            step={1}
            required
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => savePages(value)}
            aria-describedby={pagesError ? "cs-pages-err cs-pages-hint" : "cs-pages-hint"}
            aria-invalid={pagesError ? true : undefined}
          />
          {pagesError && <span id="cs-pages-err" className="small bad">{pagesError}</span>}
          <span role="status" className="small muted">{pages.status === "saving" ? "Saving…" : pages.status === "saved" ? pages.message : ""}</span>
          <span id="cs-pages-hint" className="small muted">
            Every crawled page gets SEO checks (titles, descriptions, headings) and link checks.{pagesCrawled !== null ? ` Last check crawled ${pagesCrawled} ${pagesCrawled === 1 ? "page" : "pages"}.` : ""}
          </span>
        </div>

        <div style={{ height: 1, background: "var(--rule)" }} />

        <div className="stack" style={{ gap: 10, minWidth: 0 }}>
          <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Key pages</h3>
          <span className="small muted" style={{ lineHeight: 1.5, maxWidth: 760 }}>
            Accessibility, speed, security and screenshots test the homepage plus the pages added here. A full address
            works too; only its path is kept, so it applies to every environment.
          </span>

          {rows.length > 0 && (
            <ul className="added-pages" style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {rows.map((r, i) => {
                const err = state.pageErrors?.[i];
                const n = i + 1;
                return (
                  <li key={r.key} className="added-page">
                    <div className="field">
                      <label htmlFor={`cs-label-${r.key}`}>Label</label>
                      <input
                        id={`cs-label-${r.key}`}
                        name="pageLabel"
                        className="input"
                        value={r.label}
                        onChange={(e) => update(r.key, "label", e.target.value)}
                        placeholder="e.g. Checkout"
                        maxLength={100}
                        autoComplete="off"
                        // eslint-disable-next-line jsx-a11y/no-autofocus -- focus moves to the row just added
                        autoFocus={focusKey === r.key}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor={`cs-path-${r.key}`}>Address</label>
                      <input
                        id={`cs-path-${r.key}`}
                        name="pagePath"
                        className="input"
                        value={r.path}
                        onChange={(e) => update(r.key, "path", e.target.value)}
                        placeholder="/checkout, or a full address"
                        maxLength={2000}
                        autoComplete="off"
                        spellCheck={false}
                        aria-invalid={err ? true : undefined}
                        aria-describedby={err ? `cs-path-${r.key}-err` : undefined}
                      />
                      {err && <span id={`cs-path-${r.key}-err`} className="small bad">{err}</span>}
                    </div>
                    <button type="button" className="btn btn-outline" style={iconButton} onClick={() => removeRow(r.key)} aria-label={`Remove ${r.label.trim() || `page ${n}`}`} title="Remove">
                      <MinusIcon />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addRow()} disabled={full}>
              <PlusIcon /> Add page
            </button>
            {rows.length === 0 && <span className="small muted">No pages added: only the homepage is tested.</span>}
            {full && <span className="small muted">Up to {MAX_ADDED_PAGES} pages.</span>}
          </div>

          {pickable.length > 0 && (
            <div className="stack" style={{ gap: 6, marginTop: 4 }}>
              <h4 style={{ margin: 0, fontSize: 13, fontWeight: 600 }}>Add from the last crawl</h4>
              <div className="stack" style={{ gap: 4, maxHeight: 220, overflow: "auto" }}>
                {pickable.map((pg) => (
                  <div key={pg.path} className="row" style={{ gap: 8, alignItems: "center" }}>
                    <span className="pill" style={{ fontSize: 11 }}>{pg.type}</span>
                    <code className="small" style={{ overflowWrap: "anywhere", color: "var(--ink-2)", flex: 1, minWidth: 0 }}>{pg.path}</code>
                    <button type="button" className="btn btn-outline" style={{ ...iconButton, color: "var(--accent)" }} onClick={() => addRow({ label: pg.type, path: pg.path })} disabled={full} aria-label={`Add ${pg.path}`} title="Add to key pages">
                      <PlusIcon />
                    </button>
                  </div>
                ))}
              </div>
              {hiddenCount > 0 && <span className="small muted">+{hiddenCount} more on the run’s page.</span>}
            </div>
          )}
        </div>

        <div className="row" style={{ gap: 12 }}>
          <button type="submit" className="btn btn-secondary" disabled={pending || !dirty}>{pending ? "Saving…" : "Save key pages"}</button>
          <span role="status" className={`small ${dirty ? "warn" : "muted"}`}>{dirty ? "Unsaved changes to the key pages." : state.saved ? "Saved. Applies from the next check." : "Applies from the next check."}</span>
        </div>
      </form>
    </section>
  );
}

/** Beside "Run site check": says when the key pages below have changes that haven't been saved. */
export function UnsavedSettingsNote() {
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setDirty(!!(e as CustomEvent<boolean>).detail);
    window.addEventListener(SETTINGS_DIRTY_EVENT, on);
    return () => window.removeEventListener(SETTINGS_DIRTY_EVENT, on);
  }, []);
  if (!dirty) return null;
  return (
    <a href="#site-check-settings" className="small warn" style={{ flexBasis: "100%", textAlign: "right" }}>
      Unsaved key page changes: save them first, or this check uses the saved list.
    </a>
  );
}
