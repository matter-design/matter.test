import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { AutoRefresh } from "@/components/AutoRefresh";
import { getProjectSettings, latestSiteCheck, projectWithClient, sanityFlow, sanityRunsForFlow } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { recompileSanityFlow, runSanityFlowNow } from "../actions";
import { ACTION_LABEL, stepText } from "@/lib/sanityStep";

export const dynamic = "force-dynamic";

const RUN_PILL: Record<string, string> = { running: "running", passed: "done", failed: "failed", error: "failed", aborted: "failed" };
const RUN_LABEL: Record<string, string> = { running: "Running…", passed: "Passed", failed: "Failed", error: "Error", aborted: "Aborted" };

export default async function Page({ params }: { params: Promise<{ id: string; flowId: string }> }) {
  const { id, flowId } = await params;
  const [row, flowRow, latest, runs, projCfg] = await Promise.all([projectWithClient(id), sanityFlow(flowId), latestSiteCheck(id), sanityRunsForFlow(flowId), getProjectSettings(id)]);
  if (!row || !flowRow || flowRow.flow.projectId !== id) notFound();
  const { project, client } = row;
  const flow = flowRow.flow;
  const recompile = recompileSanityFlow.bind(null, id, flowId);
  const runNow = runSanityFlowNow.bind(null, id, flowId);
  return (
    <Shell active="sanity" project={{ id, name: project.name, client: client.name, platform: project.platform, latestRunId: latest?.id }}>
      <AutoRefresh active={flow.status === "compiling"} />
      <div className="page-head"><div>
        <span className="crumbs"><Link href="/">Projects</Link> / <Link href={`/projects/${id}`}>{project.name}</Link> / <Link href={`/projects/${id}/sanity`}>Sanity flows</Link> / {flow.name}</span>
        <h1>{flow.name}</h1>
        <p className="muted">{flowRow.environmentName} · {flowRow.baseUrl}</p>
      </div></div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginTop: 20, alignItems: "start" }}>
        <section className="panel">
          <div className="section-head"><h2 style={{ fontSize: 16 }}>Instructions</h2></div>
          <form action={recompile} className="field" style={{ marginTop: 12 }}>
            <label htmlFor="source" className="label">Steps, in plain English</label>
            <textarea id="source" name="source" className="input" rows={14} defaultValue={flow.source} />
            <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 4 }}>
              <button type="submit" className="btn btn-outline btn-sm">Compile steps</button>
              <span className="small muted">One-time · ~$0.01</span>
            </div>
          </form>
        </section>

        <section className="panel">
          <div className="section-head" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 style={{ fontSize: 16 }}>Compiled steps{flow.status === "ready" ? ` · ${flow.steps.length}` : ""}</h2>
            {flow.status === "ready" && flow.steps.length > 0 ? (
              <form action={runNow} style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
                <span className="small muted">Run on:</span>
                <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" name="viewports" value="desktop" defaultChecked={projCfg.effective.sanityDefaultViewports.includes("desktop")} /> Desktop</label>
                <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" name="viewports" value="mobile" defaultChecked={projCfg.effective.sanityDefaultViewports.includes("mobile")} /> Mobile</label>
                <button type="submit" className="btn btn-dark btn-sm">Run</button>
              </form>
            ) : null}
          </div>
          {flow.status === "compiling" ? <p className="muted" style={{ marginTop: 12 }}>Compiling… this page refreshes when it's ready.</p> : null}
          {flow.status === "draft" ? <p className="muted" style={{ marginTop: 12 }}>Not compiled yet.</p> : null}
          {flow.status === "failed" ? <div className="empty" style={{ borderColor: "var(--crit)", color: "var(--crit)", marginTop: 12 }}>Compile failed: {flow.error ?? "unknown error"}. Edit the instructions and compile again.</div> : null}
          {flow.status === "ready" ? (
            flow.steps.length === 0 ? <p className="muted" style={{ marginTop: 12 }}>No steps were produced. Try rewording the instructions.</p> : (
              <ol style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
                {flow.steps.map((s, i) => (
                  <li key={i} className="list-row" style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
                    <span className="tag" style={{ flex: "none", minWidth: 58, textAlign: "center" }}>{ACTION_LABEL[s.action] ?? s.action}</span>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {s.viewport ? <span className="tag" style={{ marginRight: 6, background: "var(--chip)" }}>{s.viewport === "desktop" ? "Desktop" : "Mobile"} only</span> : null}
                      <span>{stepText(s)}</span>
                      {s.note ? <div className="small muted">{s.note}</div> : null}
                    </span>
                  </li>
                ))}
              </ol>
            )
          ) : null}
        </section>
      </div>

      <section className="panel" style={{ marginTop: 20 }}>
        <div className="section-head"><h2 style={{ fontSize: 16 }}>Runs</h2></div>
        {runs.length === 0 ? (
          <p className="muted" style={{ marginTop: 10 }}>No runs yet. {flow.status === "ready" ? "Use “Run” above." : "Compile the flow first."}</p>
        ) : (
          <ul style={{ listStyle: "none", margin: "12px 0 0", padding: 0 }}>
            {runs.map((r) => (
              <li key={r.id} className="list-row" style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Link className="cell-link" href={`/projects/${id}/sanity/${flowId}/runs/${r.id}`} style={{ flex: 1 }}>{timeAgo(r.createdAt)}</Link>
                <span className="small muted">{r.summary ? `${r.summary.devicesPassed}/${r.summary.devicesTotal} devices` : ""}</span>
                <span className={`pill status-${RUN_PILL[r.status] ?? "queued"}`}>{RUN_LABEL[r.status] ?? r.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Shell>
  );
}
