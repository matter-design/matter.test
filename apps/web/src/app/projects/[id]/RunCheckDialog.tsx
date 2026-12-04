"use client";

import { useRef, useState } from "react";
import type { AddedPage } from "@mattertest/core/keys";
import { startSiteCheck } from "@/app/actions";
import { CrawlSettings, UnsavedSettingsNote } from "./CrawlSettings";

type Env = { id: string; name: string; host: string };

/** The opt-in, key-page checks shown in the Run modal. Values match CheckCategory names the server expects. */
const OPTIONAL_CHECKS = [
  { value: "performance", label: "Performance", desc: "Core Web Vitals (LCP, INP, CLS) on the key pages. The slowest check.", default: true },
  { value: "accessibility", label: "Accessibility", desc: "axe-core WCAG 2.2 AA scan on the key pages.", default: true },
  { value: "security", label: "Security", desc: "Security headers, cookie flags and commonly exposed files.", default: true },
  { value: "visual", label: "Visual & cross-browser", desc: "Screenshots in Chrome, Firefox & Safari for the baseline. Slow.", default: false },
] as const;

/**
 * "Run site check" button that opens a modal with all the site check settings (pages to crawl and key pages).
 * Settings save themselves inside the modal; the footer button just queues the check with whatever is saved,
 * warning first if the key pages have unsaved edits.
 */
export function RunCheckDialog({ projectId, envs, inFlight, hasAuth, settings }: {
  projectId: string;
  envs: Env[];
  inFlight: boolean;
  hasAuth: boolean;
  settings: {
    crawlMaxPages: number;
    addedPages: AddedPage[];
    crawledPages: { url: string; status: number | null; depth: number; finalUrl: string | null; redirectStatus: number | null }[];
    lastCheckAt: Date | null;
    pagesCrawled: number | null;
  };
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

  return (
    <>
      <button
        type="button"
        className="btn"
        aria-haspopup="dialog"
        disabled={!envs.length || inFlight}
        onClick={() => { setOpen(true); ref.current?.showModal(); }}
      >
        {inFlight ? "Check in progress" : "Run site check"}
      </button>
      <dialog
        ref={ref}
        className="dialog"
        style={{ overflowY: "auto" }}
        aria-labelledby="rc-title"
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      >
        {open && (
          <>
            <div className="dialog-head">
              <div>
                <h2 id="rc-title">Run site check</h2>
                <span className="muted">Review the settings, then run. Pages to crawl save as you change them; use Save key pages for the key page list.</span>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="#14171F" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            </div>

            <div className="dialog-body">
              <CrawlSettings
                projectId={projectId}
                crawlMaxPages={settings.crawlMaxPages}
                addedPages={settings.addedPages}
                crawledPages={settings.crawledPages}
                lastCheckAt={settings.lastCheckAt}
                pagesCrawled={settings.pagesCrawled}
              />
            </div>

            <form action={startSiteCheck} onSubmit={() => ref.current?.close()}>
              <div className="dialog-body" style={{ borderTop: "1px solid var(--rule)", paddingTop: 20, gap: 14 }}>
                <div className="stack" style={{ gap: 2 }}>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Checks to run</h3>
                  <span className="small muted">Pick what this run includes. Skipping the slow ones makes a quick, targeted re-run.</span>
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  <span className="small muted" style={{ textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700, fontSize: 11 }}>Always run</span>
                  <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span className="pill">Crawl</span>
                    <span className="pill">SEO</span>
                    <span className="pill">Links</span>
                    <span className="small muted">They share one crawl and cover every page.</span>
                  </div>
                </div>
                <div className="stack" style={{ gap: 10 }}>
                  <span className="small muted" style={{ textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700, fontSize: 11 }}>Optional</span>
                  {OPTIONAL_CHECKS.map((c) => (
                    <label key={c.value} className="row" style={{ gap: 12, alignItems: "flex-start", cursor: "pointer" }}>
                      <input type="checkbox" name="checks" value={c.value} defaultChecked={c.default} style={{ width: 18, height: 18, marginTop: 2, flex: "none" }} />
                      <span className="stack" style={{ gap: 2 }}>
                        <strong style={{ fontWeight: 600 }}>{c.label}</strong>
                        <span className="small muted">{c.desc}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="dialog-body" style={{ borderTop: "1px solid var(--rule)", paddingTop: 18, gap: 10 }}>
                <div className="stack" style={{ gap: 2 }}>
                  <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Crawl as</h3>
                  <span className="small muted">{hasAuth ? "Logged in uses the environment's saved session to reach member-only pages." : "No saved session yet \u2014 add one under Authentication below to enable \u2018logged in\u2019."}</span>
                </div>
                <div className="row" style={{ gap: 18, flexWrap: "wrap" }}>
                  <label className="row" style={{ gap: 8, alignItems: "center", cursor: "pointer" }}>
                    <input type="radio" name="crawlAs" value="logged-out" defaultChecked />
                    <span>Logged out <span className="small muted">· default</span></span>
                  </label>
                  <label className="row" style={{ gap: 8, alignItems: "center", cursor: hasAuth ? "pointer" : "not-allowed", opacity: hasAuth ? 1 : 0.5 }}>
                    <input type="radio" name="crawlAs" value="logged-in" disabled={!hasAuth} />
                    <span>Logged in</span>
                  </label>
                </div>
              </div>
              <div className="dialog-foot">
                <label htmlFor="rc-env" className="sr-only">Environment</label>
                <select id="rc-env" name="environmentId" className="input">
                  {envs.map((e) => <option key={e.id} value={e.id}>{cap(e.name)} · {e.host}</option>)}
                </select>
                <UnsavedSettingsNote />
                <button type="submit" className="btn" disabled={!envs.length || inFlight}>Run site check</button>
              </div>
            </form>
          </>
        )}
      </dialog>
    </>
  );
}
