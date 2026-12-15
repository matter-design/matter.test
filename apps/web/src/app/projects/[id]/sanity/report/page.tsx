import Link from "next/link";
import { notFound } from "next/navigation";
import { SANITY_VIEWPORT_LABEL, type SanityViewport } from "@mattertest/core";
import { projectWithClient, sanityFlowsRollup } from "@/lib/queries";
import { dateTime } from "@/lib/format";
import { PrintButton } from "../PrintButton";

export const dynamic = "force-dynamic";

const PILL: Record<string, { bg: string; c: string; t: string }> = {
  passed: { bg: "#E8F5ED", c: "#17703F", t: "Passed" },
  failed: { bg: "#FBEBEC", c: "#B4232A", t: "Failed" },
  error: { bg: "#FBEBEC", c: "#B4232A", t: "Error" },
  aborted: { bg: "#F3F4F6", c: "#6B7280", t: "Aborted" },
  running: { bg: "#FBF3E2", c: "#9A6B00", t: "Running" },
};

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [row, flows] = await Promise.all([projectWithClient(id), sanityFlowsRollup(id)]);
  if (!row) notFound();
  const { project, client } = row;

  const withRuns = flows.filter((f) => f.latest);
  const passing = withRuns.filter((f) => f.latest!.status === "passed").length;
  const failing = withRuns.filter((f) => f.latest!.status === "failed" || f.latest!.status === "error").length;
  const allGreen = withRuns.length > 0 && passing === withRuns.length;

  return (
    <div className="rep-wrap">
      <style>{`
        .rep-wrap{max-width:900px;margin:0 auto;padding:36px 28px 72px;color:#14171F;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif}
        .rep-wrap h1{font-size:25px;margin:6px 0 4px;letter-spacing:-.3px}
        .rep-brand{font-weight:700;font-size:12px;color:#2C5BE0;text-transform:uppercase;letter-spacing:.3px}
        .rep-meta{color:#6B7280;font-size:14px}.rep-meta b{color:#14171F;font-weight:600}
        .rep-verdict{display:inline-block;margin-top:14px;padding:7px 14px;border-radius:999px;font-weight:600;font-size:14px}
        .rep-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
        .rep-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin:24px 0}
        .rep-card{border:1px solid #E7E8EC;border-radius:10px;padding:14px}
        .rep-card .n{font-size:24px;font-weight:700}.rep-card .l{color:#6B7280;font-size:11px;text-transform:uppercase;letter-spacing:.4px;margin-top:2px}
        table.roll{width:100%;border-collapse:collapse;font-size:14px;border:1px solid #E7E8EC;border-radius:10px;overflow:hidden}
        table.roll th{font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#6B7280;text-align:left;padding:10px 14px;border-bottom:1px solid #E7E8EC}
        table.roll td{padding:11px 14px;border-top:1px solid #F0F1F4;vertical-align:middle}
        .rep-pill{font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px;white-space:nowrap}
        .roll a{color:#2C5BE0;text-decoration:none}
        .rep-foot{margin-top:30px;border-top:1px solid #E7E8EC;padding-top:14px;color:#6B7280;font-size:12px}
        @media print{.no-print{display:none!important}.rep-wrap{padding:0}a{color:#14171F!important}}
      `}</style>

      <div className="rep-top">
        <div>
          <div className="rep-brand">Matter.Test · Sanity Flows — Project Report</div>
          <h1>{client.name} — {project.name}</h1>
          <div className="rep-meta"><b>Flows</b> {flows.length} &nbsp;·&nbsp; <b>Generated</b> {dateTime(new Date())}</div>
          <div className="rep-verdict" style={allGreen ? { background: "#E8F5ED", color: "#17703F" } : { background: failing ? "#FBEBEC" : "#FBF3E2", color: failing ? "#B4232A" : "#9A6B00" }}>
            ● {withRuns.length === 0 ? "No runs yet" : allGreen ? `All ${withRuns.length} flows passing` : `${passing} of ${withRuns.length} flows passing`}
          </div>
        </div>
        <div className="no-print" style={{ display: "flex", gap: 8, flex: "none" }}>
          <Link href={`/projects/${id}/sanity`} className="btn btn-outline btn-sm">Back to flows</Link>
          <PrintButton />
        </div>
      </div>

      <div className="rep-cards">
        <div className="rep-card"><div className="n" style={{ color: "#17703F" }}>{passing}</div><div className="l">Passing</div></div>
        <div className="rep-card"><div className="n" style={{ color: failing ? "#B4232A" : undefined }}>{failing}</div><div className="l">Failing</div></div>
        <div className="rep-card"><div className="n">{flows.length - withRuns.length}</div><div className="l">Never run</div></div>
      </div>

      <table className="roll">
        <thead><tr><th>Flow</th><th>Latest result</th><th>Devices</th><th>Last run</th><th></th></tr></thead>
        <tbody>
          {flows.map((f) => {
            const l = f.latest;
            const pill = l ? (PILL[l.status] ?? { bg: "#F3F4F6", c: "#6B7280", t: l.status }) : null;
            return (
              <tr key={f.id}>
                <td><strong style={{ fontWeight: 600 }}>{f.name}</strong></td>
                <td>{pill ? <span className="rep-pill" style={{ background: pill.bg, color: pill.c }}>{pill.t}{l!.summary ? ` · ${l!.summary.devicesPassed}/${l!.summary.devicesTotal}` : ""}</span> : <span className="rep-meta">Never run</span>}</td>
                <td className="rep-meta">{l ? (l.viewports ?? []).map((v: SanityViewport) => SANITY_VIEWPORT_LABEL[v]).join(" + ") : "—"}</td>
                <td className="rep-meta">{l ? dateTime(l.createdAt) : "—"}</td>
                <td>{l ? <Link href={`/projects/${id}/sanity/${f.id}/runs/${l.id}/report`}>View report →</Link> : <Link className="no-print" href={`/projects/${id}/sanity/${f.id}`}>Open</Link>}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <div className="rep-foot">Generated by Matter.Test · {client.name} — {project.name} · {dateTime(new Date())} · Each row shows the most recent run of that flow.</div>
    </div>
  );
}
