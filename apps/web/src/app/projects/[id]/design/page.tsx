import { notFound } from "next/navigation";
import { and, desc, eq, sql } from "drizzle-orm";
import { Shell } from "@/components/Shell";
import { db } from "@/lib/server";
import { latestSiteCheck, projectWithClient } from "@/lib/queries";
import { environments as environmentsTable, findings as findingsTable, runs as runsTable, tasks as tasksTable } from "@mattertest/db";
import { startFigmaCompare } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const [row, latest] = await Promise.all([projectWithClient(id), latestSiteCheck(id)]);
  if (!row) notFound();
  const { project, client } = row;
  const error = (await searchParams).error;

  const [envs, designFindings, figmaRuns] = await Promise.all([
    db.select({ id: environmentsTable.id, name: environmentsTable.name, baseUrl: environmentsTable.baseUrl }).from(environmentsTable).where(eq(environmentsTable.projectId, id)),
    db.select({ id: findingsTable.id, rule: findingsTable.rule, severity: findingsTable.severity, title: findingsTable.title, url: findingsTable.url, detail: findingsTable.detail, state: findingsTable.state, evidence: findingsTable.evidence, updatedAt: findingsTable.updatedAt })
      .from(findingsTable)
      .where(and(eq(findingsTable.projectId, id), eq(findingsTable.category, "design")))
      .orderBy(desc(findingsTable.updatedAt))
      .limit(50),
    db.select({ summary: runsTable.summary, createdAt: runsTable.createdAt, status: runsTable.status })
      .from(runsTable)
      .innerJoin(tasksTable, eq(tasksTable.id, runsTable.taskId))
      .where(and(eq(tasksTable.projectId, id), eq(tasksTable.kind, "triage"), sql`${tasksTable.params} ->> 'figmaUrl' is not null`))
      .orderBy(desc(runsTable.createdAt))
      .limit(1),
  ]);

  const fig = figmaRuns[0]?.summary as { designShot?: string; pageShot?: string; matches?: number; findings?: number; pageUrl?: string } | undefined;
  const figWhen = figmaRuns[0]?.createdAt ? new Date(figmaRuns[0].createdAt).toLocaleString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }) : null;
  const shotBox = { flex: 1, minWidth: 240, border: "1px solid var(--rule)", borderRadius: 6, overflow: "hidden" } as const;
  const shotImg = { width: "100%", height: "auto", maxHeight: 520, objectFit: "contain" as const, display: "block", background: "var(--panel,#fff)" };

  const start = startFigmaCompare.bind(null, id);

  return (
    <Shell active="design" project={{ id, name: project.name, client: client.name, platform: project.platform, latestRunId: latest?.id }}>
      <div className="page-head"><div><h1>Design QA</h1><p className="muted" style={{ margin: 0 }}>Compare a Figma design against the live page. Findings land here as <b>design</b> issues.</p></div></div>

      {error ? <div className="empty" style={{ borderColor: "var(--bad,#C0362C)", color: "var(--bad,#C0362C)", marginTop: 14, marginBottom: 0 }}>{error}</div> : null}

      <section className="panel" style={{ marginTop: 18 }}>
        <div className="section-head"><h2 style={{ fontSize: 16 }}>Compare a design</h2></div>
        <form action={start} className="stack" style={{ gap: 12, maxWidth: 680 }}>
          <label className="stack" style={{ gap: 6 }}>
            <span><b>Figma URL</b> <span className="small muted">— deep-link to the node (contains <code>node-id=…</code>)</span></span>
            <input name="figmaUrl" className="input" type="url" required placeholder="https://www.figma.com/design/…?node-id=123-456" />
          </label>
          <label className="stack" style={{ gap: 6 }}>
            <span><b>Page URL</b> <span className="small muted">— the implemented screen</span></span>
            <input name="pageUrl" className="input" type="url" required placeholder="https://staging.example.com/signup" />
          </label>
          {envs.length ? (
            <label className="stack" style={{ gap: 6 }}>
              <span><b>Environment</b> <span className="small muted">— optional, for the saved sign-in session</span></span>
              <select name="environmentId" className="input" defaultValue="">
                <option value="">None</option>
                {envs.map((e) => <option key={e.id} value={e.id}>{e.name}{e.baseUrl ? ` — ${e.baseUrl}` : ""}</option>)}
              </select>
            </label>
          ) : null}
          <div><button className="btn primary" type="submit">Compare design</button></div>
        </form>
        <p className="small muted" style={{ marginTop: 10 }}>Needs <code>FIGMA_TOKEN</code> set on the worker. The compare is semantic (labels, fields, options), not a pixel diff.</p>
      </section>

      {fig && (fig.designShot || fig.pageShot) ? (
        <section className="panel" style={{ marginTop: 16 }}>
          <div className="section-head"><h2 style={{ fontSize: 16 }}>Latest comparison</h2></div>
          <p className="small muted" style={{ marginTop: 0 }}>{figWhen ? `${figWhen} · ` : ""}{typeof fig.matches === "number" ? `${fig.matches} matches` : ""}{typeof fig.findings === "number" ? ` · ${fig.findings} issue${fig.findings === 1 ? "" : "s"}` : ""}</p>
          <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
            {fig.designShot ? (
              <div style={shotBox}>
                <div className="small muted" style={{ padding: "6px 10px", borderBottom: "1px solid var(--rule)" }}>Design (Figma)</div>
                <a href={`/artefacts/${fig.designShot}`} target="_blank" rel="noreferrer"><img src={`/artefacts/${fig.designShot}`} alt="Figma design" style={shotImg} /></a>
              </div>
            ) : null}
            {fig.pageShot ? (
              <div style={shotBox}>
                <div className="small muted" style={{ padding: "6px 10px", borderBottom: "1px solid var(--rule)" }}>Live page{fig.pageUrl ? ` — ${fig.pageUrl}` : ""}</div>
                <a href={`/artefacts/${fig.pageShot}`} target="_blank" rel="noreferrer"><img src={`/artefacts/${fig.pageShot}`} alt="Live page" style={shotImg} /></a>
              </div>
            ) : null}
          </div>
          <p className="small muted" style={{ marginTop: 8 }}>Issues found on the page are <b>outlined and numbered</b> on the live screenshot. Click an image to open it full size. The design may be downscaled to fit; a single frame is sharper.</p>
        </section>
      ) : null}

      <section className="panel" style={{ marginTop: 16 }}>
        <div className="section-head"><h2 style={{ fontSize: 16 }}>Design findings</h2></div>
        {designFindings.length ? (
          <div className="stack" style={{ gap: 0 }}>
            {designFindings.map((f) => (
              <div key={f.id} className="list-row" style={{ display: "flex", justifyContent: "space-between", gap: 16, padding: "12px 0", borderTop: "1px solid var(--rule)" }}>
                <div>
                  <div>{(() => { const m = (f.evidence as { mark?: number | null } | null)?.mark; return m ? <span className="chip" style={{ background: "var(--ink,#111827)", color: "#fff", marginRight: 6 }}>{m}</span> : null; })()}<b>{f.title}</b> <span className={`chip sev-${f.severity}`}>{f.severity}</span></div>
                  {f.detail ? <div className="small muted">{f.detail}</div> : null}
                  <div className="small muted"><code>{f.rule}</code> · {f.url}</div>
                </div>
                <div className="small muted" style={{ whiteSpace: "nowrap" }}>{f.state}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted" style={{ margin: 0 }}>No design findings yet. Run a compare above.</p>
        )}
      </section>
    </Shell>
  );
}
