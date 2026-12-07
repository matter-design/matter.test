"use client";

import { useActionState, useState } from "react";
import { deleteProject } from "@/app/actions";

/** Delete a whole project and all its data, after typing its name. Mirrors DeletePlan. */
export function DeleteProject({ projectId, name }: { projectId: string; name: string }) {
  const [state, action, pending] = useActionState(deleteProject, {});
  const [typed, setTyped] = useState("");
  return (
    <details className="small">
      <summary style={{ cursor: "pointer", color: "var(--crit)" }}>Delete project</summary>
      <form action={action} className="stack" style={{ gap: 8, marginTop: 8 }}>
        <input type="hidden" name="projectId" value={projectId} />
        <span>
          Deleting {name} removes every site check and finding, all its test plans (requirements, client questions, every version, user stories, scenarios and test cases), its sources, environments and settings. This can’t be undone.
        </span>
        <label htmlFor="delete-project">Type <strong>{name}</strong> to confirm</label>
        <input id="delete-project" name="confirm" className="input" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} style={{ minHeight: 36 }} />
        {state.error && <span className="small" style={{ color: "var(--crit)" }}>{state.error}</span>}
        <button type="submit" className="btn btn-sm btn-danger" disabled={pending || typed.trim().toLowerCase() !== name.toLowerCase()} style={{ alignSelf: "flex-start" }}>
          {pending ? "Deleting…" : "Delete project"}
        </button>
      </form>
    </details>
  );
}
