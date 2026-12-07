"use client";

import { useState } from "react";
import Link from "next/link";
import { archiveRun, unarchiveRun } from "@/app/actions";
import { RunStatus } from "@/components/badges";
import { TRIGGER_LABEL, plural, timeAgo } from "@/lib/format";

export type RunItem = {
  id: string;
  kind: string;
  title: string;
  status: string;
  trigger: string;
  createdAt: Date;
  finishedAt: Date | null;
  findings: number | null;
  isLatest: boolean;
};

const ArchiveIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="4" rx="1" /><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" /></svg>
);
const RestoreIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7v6h6" /><path d="M3.5 13a9 9 0 1 0 2.3-9.3L3 7" /></svg>
);

function Row({ r, projectId, archived }: { r: RunItem; projectId: string; archived: boolean }) {
  const title =
    r.kind === "ingest" || r.kind === "plan" ? <Link className="list-title" href={`/projects/${projectId}/assets`} style={{ textDecoration: "none" }}>{r.title}</Link>
    : r.status === "done" ? <Link className="list-title" href={`/runs/${r.id}`} style={{ textDecoration: "none" }}>{r.title}</Link>
    : <span className="list-title">{r.title}</span>;
  return (
    <div className="list-row" style={archived ? { opacity: 0.6 } : undefined}>
      <span>
        {title}
        <span className="list-sub">{TRIGGER_LABEL[r.trigger] ?? r.trigger} · {timeAgo(r.finishedAt ?? r.createdAt)}{r.findings !== null ? ` · ${plural(r.findings, "finding")}` : ""}</span>
      </span>
      <span className="row" style={{ gap: 8, flexWrap: "nowrap", alignItems: "center" }}>
        {!archived && r.isLatest && <a className="small" href={`/runs/${r.id}/report`} download style={{ fontWeight: 600 }}>PDF</a>}
        <RunStatus status={r.status} />
        <form action={archived ? unarchiveRun : archiveRun}>
          <input type="hidden" name="runId" value={r.id} />
          <button type="submit" className="icon-btn" style={{ width: 32, height: 32, background: "transparent", color: "var(--ink-2)" }} title={archived ? "Restore" : "Archive"} aria-label={`${archived ? "Restore" : "Archive"} ${r.title}`}>
            {archived ? <RestoreIcon /> : <ArchiveIcon />}
          </button>
        </form>
      </span>
    </div>
  );
}

/** Recent runs list with a "Show archived" toggle; each row can be archived (hidden from the list and the scores) or restored. */
export function RecentRuns({ projectId, active, archived }: { projectId: string; active: RunItem[]; archived: RunItem[] }) {
  const [show, setShow] = useState(false);
  return (
    <section className="panel">
      <div className="section-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: 16 }}>Recent runs</h2>
        {archived.length > 0 && (
          <button type="button" className="small" onClick={() => setShow((s) => !s)} style={{ background: "none", border: 0, color: "var(--accent)", cursor: "pointer", fontWeight: 600 }}>
            {show ? "Hide archived" : `Show archived (${archived.length})`}
          </button>
        )}
      </div>
      {active.length === 0 && <p className="muted" style={{ margin: 0 }}>No runs yet.</p>}
      {active.map((r) => <Row key={r.id} r={r} projectId={projectId} archived={false} />)}
      {show && archived.map((r) => <Row key={r.id} r={r} projectId={projectId} archived />)}
    </section>
  );
}
