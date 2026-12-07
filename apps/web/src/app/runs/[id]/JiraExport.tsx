"use client";

import { useActionState, useRef, useState } from "react";
import { exportFindingsToJira, type JiraExportResult } from "@/app/actions";

type Cat = { category: string; label: string; count: number };

/** "Export to Jira" button (beside Client report) that opens a modal: Jira key + which categories to file. */
export function JiraExport({ runId, categories, jiraKey }: { runId: string; categories: Cat[]; jiraKey: string | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState<JiraExportResult, FormData>(exportFindingsToJira, {});
  if (!categories.length) return null;
  return (
    <>
      <button type="button" className="btn btn-outline" aria-haspopup="dialog" onClick={() => { setOpen(true); ref.current?.showModal(); }}>
        Export to Jira
      </button>
      <dialog
        ref={ref}
        className="dialog"
        style={{ overflowY: "auto" }}
        aria-labelledby="je-title"
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      >
        {open && (
          <form action={action}>
            <div className="dialog-head">
              <div>
                <h2 id="je-title">Export to Jira</h2>
                <span className="muted">An Epic for this check, a Task per selected category under it. Re-exporting updates them.</span>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="#14171F" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            </div>

            <div className="dialog-body">
              <input type="hidden" name="runId" value={runId} />
              <div className="field">
                <label htmlFor="je-key">Jira project key</label>
                <input id="je-key" name="jiraProject" className="input" defaultValue={jiraKey ?? ""} placeholder="e.g. SKN" autoCapitalize="characters" style={{ textTransform: "uppercase", maxWidth: 220 }} />
                <span className="small muted">{jiraKey ? "From the project settings; change it here to update it." : "Set the project's Jira key to export."}</span>
              </div>

              <div className="stack" style={{ gap: 8 }}>
                <span className="small muted" style={{ textTransform: "uppercase", letterSpacing: 0.5, fontWeight: 700, fontSize: 11 }}>Categories to export</span>
                {categories.map((c) => (
                  <label key={c.category} className="row" style={{ gap: 10, alignItems: "center", cursor: "pointer" }}>
                    <input type="checkbox" name="categories" value={c.category} defaultChecked style={{ width: 17, height: 17 }} />
                    <span style={{ fontWeight: 600 }}>{c.label}</span>
                    <span className="small muted">{c.count} open</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="dialog-foot">
              {state.error && <span className="small bad" style={{ marginRight: "auto" }}>{state.error}</span>}
              {state.ok && <span className="small" style={{ marginRight: "auto", color: "#17703F" }}>{state.ok}</span>}
              <button type="button" className="btn btn-outline" onClick={() => ref.current?.close()}>Close</button>
              <button type="submit" className="btn" disabled={pending}>{pending ? "Creating…" : "Create tickets"}</button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
