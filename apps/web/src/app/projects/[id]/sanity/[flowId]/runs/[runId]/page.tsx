import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { AutoRefresh } from "@/components/AutoRefresh";
import { SANITY_VIEWPORT_LABEL, type SanityStep, type SanityViewport, type SanityViewportResult } from "@mattertest/core";
import { ACTION_LABEL, stepText } from "@/lib/sanityStep";
import { latestSiteCheck, projectWithClient, sanityFlow, sanityRun } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { abortSanityRun } from "../../../actions";
import { EditInstructionsDialog } from "../../../EditInstructionsDialog";

export const dynamic = "force-dynamic";

const RUN_PILL: Record<string, string> = { running: "running", passed: "done", failed: "failed", error: "failed", aborted: "failed" };
const RUN_LABEL: Record<string, string> = { running: "Running…", passed: "Passed", failed: "Failed", error: "Error", aborted: "Aborted" };
const VP_PILL: Record<string, string> = { pass: "done", fail: "failed", error: "failed" };
const VP_LABEL: Record<string, string> = { pass: "Passed", fail: "Failed", error: "Error" };

function Mark({ status }: { status: string }) {
  if (status === "pass") return <span style={{ color: "var(--ok, #17703F)", fontWeight: 700 }} aria-label="passed">✓</span>;
  if (status === "fail") return <span style={{ color: "var(--crit)", fontWeight: 700 }} aria-label="failed">✗</span>;
  return <span className="muted" aria-label="skipped">–</span>;
}

function Device({ v, runId, flowSteps }: { v: SanityViewportResult; runId: string; flowSteps: SanityStep[] }) {
  const w = v.viewport === "mobile" ? 30 : 44;
  const h = v.viewport === "mobile" ? 44 : 30;
  return (
    <section className="panel">
      <div className="section-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <h2 style={{ fontSize: 16 }}>{SANITY_VIEWPORT_LABEL[v.viewport]}</h2>
        <span className={`pill status-${VP_PILL[v.status] ?? "queued"}`}>{VP_LABEL[v.status] ?? v.status}</span>
      </div>
      {v.error ? <div className="empty" style={{ borderColor: "var(--crit)", color: "var(--crit)", marginTop: 10 }}>{v.error}</div> : null}
      {v.video ? (
        <details style={{ marginTop: 10 }} open>
          <summary className="small muted">Screen recording (failed run)</summary>
          {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
          <video controls preload="metadata" src={`/sanity-runs/${runId}/video/${v.viewport}.webm`} style={{ width: "100%", marginTop: 8, borderRadius: 8, border: "1px solid var(--border)", background: "#000" }} />
        </details>
      ) : null}
      <ol style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
        {v.steps.map((s) => (
          <li key={s.index} className="list-row" style={{ display: "flex", gap: 10, alignItems: "flex-start", opacity: s.status === "skipped" ? 0.55 : 1 }}>
            <span style={{ flex: "none", width: 16, textAlign: "center" }}><Mark status={s.status} /></span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="small"><span className="tag" style={{ marginRight: 6, fontSize: 10 }}>{ACTION_LABEL[s.action] ?? s.action}</span>{(() => { const full = flowSteps[s.index]; return full && full.action === s.action ? stepText(full) : (s.target || ""); })()}</span>
              {s.status === "fail" && s.detail ? <div className="small" style={{ color: "var(--crit)", marginTop: 3 }}>{s.detail}</div> : null}
              {s.status === "skipped" && s.detail ? <div className="small muted" style={{ marginTop: 3 }}>{s.detail}</div> : null}
              {s.status === "pass" && s.detail ? <div className="small" style={{ color: "var(--warn, #9a6b00)", marginTop: 3 }}>flaky — {s.detail}</div> : null}
            </span>
            {s.screenshot ? (
              <a href={`/sanity-runs/${runId}/shot/${v.viewport}-${s.index}.png`} target="_blank" rel="noreferrer" style={{ flex: "none" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/sanity-runs/${runId}/shot/${v.viewport}-${s.index}.png`} alt="" width={w} height={h} style={{ borderRadius: 5, border: "1px solid var(--border)", objectFit: "cover", display: "block" }} />
              </a>
            ) : null}
            {s.ms != null ? <span className="small muted" style={{ flex: "none", width: 42, textAlign: "right" }}>{(s.ms / 1000).toFixed(1)}s</span> : null}
          </li>
        ))}
      </ol>
      {v.consoleErrors && v.consoleErrors.length ? (
        <details style={{ marginTop: 10 }}>
          <summary className="small muted">{v.consoleErrors.length} page console error{v.consoleErrors.length === 1 ? "" : "s"} <span className="muted">(logged by the site, separate from step results)</span></summary>
          <pre className="small" style={{ whiteSpace: "pre-wrap", color: "var(--crit)", marginTop: 6 }}>{v.consoleErrors.slice(0, 5).join("\n")}</pre>
        </details>
      ) : null}
    </section>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string; flowId: string; runId: string }> }) {
  const { id, flowId, runId } = await params;
  const [row, run, latest, flowRow] = await Promise.all([projectWithClient(id), sanityRun(runId), latestSiteCheck(id), sanityFlow(flowId)]);
  if (!row || !run || run.projectId !== id || run.flowId !== flowId) notFound();
  const { project, client } = row;
  const r = run.run;
  const results = r.results ?? [];
  return (
    <Shell active="sanity" project={{ id, name: project.name, client: client.name, platform: project.platform, latestRunId: latest?.id }}>
      <AutoRefresh active={r.status === "running"} />
      <div className="page-head">
        <div>
          <span className="crumbs"><Link href="/">Projects</Link> / <Link href={`/projects/${id}/sanity`}>Sanity flows</Link> / <Link href={`/projects/${id}/sanity/${flowId}`}>{run.flowName}</Link> / Run</span>
          <h1>{run.flowName}</h1>
          <p className="muted">{timeAgo(r.createdAt)} · {r.summary ? `${r.summary.devicesPassed} of ${r.summary.devicesTotal} devices passed` : RUN_LABEL[r.status] ?? r.status}</p>
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
          <Link href={`/projects/${id}/sanity/${flowId}/runs/${runId}/report`} className="btn btn-outline btn-sm">Report</Link>
          <EditInstructionsDialog projectId={id} flowId={flowId} source={flowRow?.flow.source ?? ""} viewports={r.viewports ?? []} />
          <span className={`pill status-${RUN_PILL[r.status] ?? "queued"}`}>{RUN_LABEL[r.status] ?? r.status}</span>
          {r.status === "running" ? <form action={abortSanityRun.bind(null, id, flowId, runId)}><button type="submit" className="btn btn-danger btn-sm">Abort</button></form> : null}
        </div>
      </div>

      {r.status === "running" && r.progress ? (
        <div style={{ marginTop: 20 }}>
          <div className="small muted" style={{ marginBottom: 6 }}>{r.progress.label}</div>
          <div style={{ height: 8, background: "var(--chip)", borderRadius: 999, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${r.progress.total ? Math.round((r.progress.done / r.progress.total) * 100) : 0}%`, background: "var(--accent)", transition: "width .3s" }} />
          </div>
        </div>
      ) : null}
      {r.status === "running" && results.length === 0 ? <p className="muted" style={{ marginTop: 20 }}>Running on {(r.viewports ?? []).map((v: SanityViewport) => SANITY_VIEWPORT_LABEL[v]).join(" and ") || "the selected devices"}… this page refreshes as results come in.</p> : null}
      {r.status === "error" && results.length === 0 ? <div className="empty" style={{ borderColor: "var(--crit)", color: "var(--crit)", marginTop: 20 }}>Run failed: {r.error ?? "unknown error"}.</div> : null}

      {results.length ? (
        <div style={{ display: "grid", gridTemplateColumns: results.length > 1 ? "1fr 1fr" : "1fr", gap: 20, marginTop: 20, alignItems: "start" }}>
          {results.map((v) => <Device key={v.viewport} v={v} runId={runId} flowSteps={flowRow?.flow.steps ?? []} />)}
        </div>
      ) : null}
    </Shell>
  );
}
