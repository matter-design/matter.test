import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { latestSiteCheck, projectWithClient, sanityFlowsForProject } from "@/lib/queries";
import { plural, timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "queued" },
  compiling: { label: "Compiling…", cls: "running" },
  ready: { label: "Ready", cls: "done" },
  failed: { label: "Failed", cls: "failed" },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row, latest] = await Promise.all([projectWithClient(id), latestSiteCheck(id)]);
  if (!row) notFound();
  const { project, client } = row;
  const flows = await sanityFlowsForProject(id);
  return (
    <Shell active="sanity" project={{ id, name: project.name, client: client.name, platform: project.platform, latestRunId: latest?.id }}>
      <div className="page-head">
        <div>
          <span className="crumbs"><Link href="/">Projects</Link> / <Link href={`/projects/${id}`}>{project.name}</Link> / Sanity flows</span>
          <h1>Sanity flows</h1>
          <p className="muted">Write a flow in plain English, run it on desktop and mobile. Runs cost nothing.</p>
        </div>
        <div style={{ display: "flex", gap: 8 }}><Link className="btn btn-outline" href={`/projects/${id}/sanity/report`}>Project report</Link><Link className="btn btn-dark" href={`/projects/${id}/sanity/new`}>New flow</Link></div>
      </div>

      {flows.length === 0 ? (
        <div className="empty" style={{ marginTop: 20 }}>No flows yet. <Link href={`/projects/${id}/sanity/new`}>Write your first one</Link> — pages to visit, buttons to click, what to check.</div>
      ) : (
        <div className="table-wrap" style={{ marginTop: 20 }}>
          <table>
            <thead><tr><th>Flow</th><th>Environment</th><th>Status</th><th>Steps</th><th></th></tr></thead>
            <tbody>
              {flows.map((f) => {
                const s = STATUS[f.status] ?? { label: "Draft", cls: "queued" };
                return (
                  <tr key={f.id}>
                    <td><Link className="cell-link" href={`/projects/${id}/sanity/${f.id}`}>{f.name}</Link><div className="small muted">updated {timeAgo(f.updatedAt)}</div></td>
                    <td>{f.environmentName}</td>
                    <td><span className={`pill status-${s.cls}`}>{s.label}</span></td>
                    <td>{f.status === "ready" ? plural(f.stepCount, "step") : "—"}</td>
                    <td style={{ textAlign: "right" }}><Link className="btn btn-outline btn-sm" href={`/projects/${id}/sanity/${f.id}`}>Open</Link></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Shell>
  );
}
