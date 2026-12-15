"use client";

import { useRef, useState } from "react";
import { recompileSanityFlow, recompileAndRunSanityFlow } from "./actions";
import type { SanityViewport } from "@mattertest/core";

/** "Edit instructions" button + modal. Saving recompiles the flow (redirects to the flow page to review steps). */
export function EditInstructionsDialog({ projectId, flowId, source, viewports }: { projectId: string; flowId: string; source: string; viewports: SanityViewport[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const saveAction = recompileSanityFlow.bind(null, projectId, flowId);
  const saveAndRunAction = recompileAndRunSanityFlow.bind(null, projectId, flowId, viewports);
  return (
    <>
      <button
        type="button"
        className="btn btn-outline btn-sm"
        aria-haspopup="dialog"
        onClick={() => { setOpen(true); ref.current?.showModal(); }}
      >
        Edit instructions
      </button>
      <dialog
        ref={ref}
        className="dialog"
        style={{ overflowY: "auto" }}
        aria-labelledby="ei-title"
        onClose={() => setOpen(false)}
        onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close(); }}
      >
        {open && (
          <>
            <div className="dialog-head">
              <div>
                <h2 id="ei-title">Edit instructions</h2>
                <span className="muted">Save recompiles and shows the steps. Save &amp; re-run recompiles, then runs it again on the same devices.</span>
              </div>
              <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 3.5l9 9M12.5 3.5l-9 9" stroke="#14171F" strokeWidth="2" strokeLinecap="round" /></svg>
              </button>
            </div>
            <form action={saveAction} onSubmit={() => ref.current?.close()}>
              <div className="dialog-body">
                <label htmlFor="ei-source" className="sr-only">Instructions</label>
                <textarea
                  id="ei-source"
                  name="source"
                  className="input"
                  rows={14}
                  defaultValue={source}
                  style={{ width: "100%", fontFamily: "inherit", resize: "vertical" }}
                />
                <p className="small muted" style={{ marginTop: 8 }}>
                  Plain-English steps, one per line. Use &ldquo;If &hellip;&rdquo; for a conditional step, and &ldquo;Desktop:&rdquo; / &ldquo;Mobile:&rdquo; headings to scope steps to a viewport.
                </p>
              </div>
              <div className="dialog-foot">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => ref.current?.close()}>Cancel</button>
                <button type="submit" className="btn btn-outline btn-sm">Save</button>
                <button type="submit" formAction={saveAndRunAction} className="btn btn-dark btn-sm">Save &amp; re-run</button>
              </div>
            </form>
          </>
        )}
      </dialog>
    </>
  );
}
