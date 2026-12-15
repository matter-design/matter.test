"use client";
import { saveSanityRunNotes } from "./actions";

/** Report notes/questions: the saved text prints; a no-print editor lets a tester change it. */
export function RunNotes({ projectId, flowId, runId, notes }: { projectId: string; flowId: string; runId: string; notes: string }) {
  const action = saveSanityRunNotes.bind(null, projectId, flowId, runId);
  return (
    <div>
      {notes ? (
        <div style={{ whiteSpace: "pre-wrap", marginBottom: 8 }}>{notes}</div>
      ) : (
        <p className="rep-note muted no-print" style={{ margin: "0 0 8px" }}>No notes yet.</p>
      )}
      <details className="no-print" {...(notes ? {} : { open: true })}>
        <summary className="small muted" style={{ cursor: "pointer" }}>{notes ? "Edit notes & questions" : "Add notes & questions for the client"}</summary>
        <form action={action} style={{ marginTop: 8 }}>
          <textarea name="notes" defaultValue={notes} rows={6} className="input" style={{ width: "100%", fontFamily: "inherit", resize: "vertical" }} placeholder="Notes for the team, or questions to raise with the client…" />
          <div style={{ marginTop: 8 }}><button type="submit" className="btn btn-dark btn-sm">Save notes</button></div>
        </form>
      </details>
    </div>
  );
}
