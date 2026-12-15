import { SANITY_VIEWPORT_LABEL, type SanityStep, type SanityViewport, type SanityViewportResult } from "@mattertest/core";
import { dateTime, duration } from "@/lib/format";
import { ACTION_LABEL, stepText } from "@/lib/sanityStep";
import { RunNotes } from "./RunNotes";

type RunData = {
  status: string;
  viewports?: SanityViewport[] | null;
  createdAt: Date;
  finishedAt: Date | null;
  summary?: { devicesPassed: number; devicesTotal: number } | null;
  notes?: string | null;
  results?: SanityViewportResult[] | null;
};

function Mark({ status }: { status: string }) {
  if (status === "pass") return <span style={{ color: "#17703F", fontWeight: 700 }}>✓</span>;
  if (status === "fail") return <span style={{ color: "#B4232A", fontWeight: 700 }}>✗</span>;
  return <span style={{ color: "#9CA3AF" }}>–</span>;
}

function DeviceBlock({ v, steps, assetBase }: { v: SanityViewportResult; steps: SanityStep[]; assetBase: string }) {
  const pill = v.status === "pass" ? { bg: "#E8F5ED", c: "#17703F", t: "Passed" } : { bg: "#FBEBEC", c: "#B4232A", t: v.status === "error" ? "Error" : "Failed" };
  return (
    <div className="rep-device">
      <div className="rep-device-head">
        <h3>{SANITY_VIEWPORT_LABEL[v.viewport]}</h3>
        <span className="rep-pill" style={{ background: pill.bg, color: pill.c }}>{pill.t}</span>
      </div>
      {v.error ? <div className="rep-err">{v.error}</div> : null}
      <table className="rep-table">
        <tbody>
          {v.steps.map((s) => {
            const full = steps[s.index];
            const text = full && full.action === s.action ? stepText(full) : s.target || "";
            return (
              <tr key={s.index} style={{ opacity: s.status === "skipped" ? 0.55 : 1 }}>
                <td style={{ width: 18, textAlign: "center" }}><Mark status={s.status} /></td>
                <td>
                  <span className="rep-tag">{ACTION_LABEL[s.action] ?? s.action}</span>{text}
                  {s.status === "fail" && s.detail ? <div className="rep-note err">{s.detail}</div> : null}
                  {s.status === "pass" && s.detail ? <div className="rep-note flaky">flaky — {s.detail}</div> : null}
                  {s.status === "skipped" && s.detail ? <div className="rep-note muted">{s.detail}</div> : null}
                </td>
                <td className="rep-time">{s.ms != null ? `${(s.ms / 1000).toFixed(1)}s` : ""}</td>
                <td style={{ width: 44 }}>
                  {s.screenshot ? <a href={`${assetBase}/shot/${v.viewport}-${s.index}.png`} target="_blank" rel="noreferrer">{/* eslint-disable-next-line @next/next/no-img-element */}<img src={`${assetBase}/shot/${v.viewport}-${s.index}.png`} alt="" width={v.viewport === "mobile" ? 26 : 40} height={v.viewport === "mobile" ? 40 : 26} style={{ borderRadius: 4, border: "1px solid #E7E8EC", objectFit: "cover", display: "block" }} /></a> : null}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {v.video ? <div className="rep-video"><a href={`${assetBase}/video/${v.viewport}.webm`} target="_blank" rel="noreferrer">▶ Screen recording (failed run)</a></div> : null}
      {v.consoleErrors && v.consoleErrors.length ? <div className="rep-note muted" style={{ padding: "8px 14px" }}>{v.consoleErrors.length} page console error{v.consoleErrors.length === 1 ? "" : "s"}: {v.consoleErrors.slice(0, 3).join(" · ")}</div> : null}
    </div>
  );
}

const REPORT_CSS = `
  .rep-wrap{max-width:900px;margin:0 auto;padding:36px 28px 72px;color:#14171F;font:15px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif}
  .rep-wrap h1{font-size:25px;margin:6px 0 4px;letter-spacing:-.3px}
  .rep-brand{font-weight:700;font-size:12px;color:#2C5BE0;text-transform:uppercase;letter-spacing:.3px}
  .rep-meta{color:#6B7280;font-size:14px}.rep-meta b{color:#14171F;font-weight:600}
  .rep-verdict{display:inline-block;margin-top:14px;padding:7px 14px;border-radius:999px;font-weight:600;font-size:14px}
  .rep-cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:24px 0}
  .rep-card{border:1px solid #E7E8EC;border-radius:10px;padding:14px}
  .rep-card .n{font-size:24px;font-weight:700;letter-spacing:-.5px}.rep-card .l{color:#6B7280;font-size:11px;text-transform:uppercase;letter-spacing:.4px;margin-top:2px}
  .rep-wrap h2{font-size:16px;margin:30px 0 12px;padding-bottom:6px;border-bottom:1px solid #E7E8EC}
  .rep-device{border:1px solid #E7E8EC;border-radius:10px;overflow:hidden;margin-bottom:16px;page-break-inside:avoid}
  .rep-device-head{display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid #E7E8EC}
  .rep-device-head h3{margin:0;font-size:15px}
  .rep-pill{font-size:12px;font-weight:600;padding:3px 10px;border-radius:999px}
  .rep-table{width:100%;border-collapse:collapse;font-size:13.5px}
  .rep-table td{padding:8px 14px;border-top:1px solid #F0F1F4;vertical-align:top}.rep-table tr:first-child td{border-top:none}
  .rep-tag{display:inline-block;background:#F3F4F6;color:#374151;font-size:10px;font-weight:700;border-radius:5px;padding:2px 6px;margin-right:7px;vertical-align:1px}
  .rep-time{color:#6B7280;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .rep-note{font-size:12px;margin-top:3px}
  .rep-note.err{color:#B4232A}.rep-note.flaky{color:#9A6B00}.rep-note.muted{color:#6B7280}
  .rep-err{margin:10px 14px;padding:8px 12px;border:1px solid #B4232A;border-radius:8px;color:#B4232A;font-size:13px}
  .rep-video{padding:10px 14px;border-top:1px solid #F0F1F4;font-size:13px}
  .rep-video a,.rep-find a{color:#2C5BE0;text-decoration:none}
  .rep-find{border:1px solid #E7E8EC;border-radius:10px}
  .rep-finding{display:flex;gap:10px;padding:12px 14px;border-top:1px solid #E7E8EC}.rep-finding:first-child{border-top:none}
  .rep-sev{flex:none;font-size:10px;font-weight:700;padding:3px 7px;border-radius:6px;height:fit-content}
  .rep-sev.block{background:#FBEBEC;color:#B4232A}.rep-sev.note{background:#FBF3E2;color:#9A6B00}.rep-sev.ok{background:#E8F5ED;color:#17703F}
  .rep-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}
  .rep-foot{margin-top:34px;border-top:1px solid #E7E8EC;padding-top:14px;color:#6B7280;font-size:12px}
  @media print{.no-print{display:none!important}.rep-wrap{padding:0}a{color:#14171F!important}}
`;

export function ReportView({ flowName, projectName, clientName, run, steps, assetBase, actions, notesEditor }: {
  flowName: string;
  projectName: string;
  clientName: string;
  run: RunData;
  steps: SanityStep[];
  assetBase: string;
  actions?: React.ReactNode;
  notesEditor?: { projectId: string; flowId: string; runId: string } | null;
}) {
  const results = run.results ?? [];
  const all = results.flatMap((v) => v.steps);
  const executed = all.filter((s) => s.status !== "skipped");
  const passed = all.filter((s) => s.status === "pass");
  const failed = all.filter((s) => s.status === "fail");
  const flaky = all.filter((s) => s.status === "pass" && s.detail);
  const dur = duration(run.createdAt, run.finishedAt);
  const vps = (run.viewports ?? results.map((v) => v.viewport)).map((v) => SANITY_VIEWPORT_LABEL[v]).join(" + ");
  const verdict = run.status === "passed"
    ? { bg: "#E8F5ED", c: "#17703F", t: `Passed — all ${results.length} device${results.length === 1 ? "" : "s"}` }
    : { bg: "#FBEBEC", c: "#B4232A", t: `${run.status === "aborted" ? "Aborted" : run.status === "error" ? "Error" : "Failed"} — ${run.summary ? `${run.summary.devicesPassed} of ${run.summary.devicesTotal}` : results.filter((v) => v.status === "pass").length + " of " + results.length} device${results.length === 1 ? "" : "s"} passed` };
  const stepTextFor = (idx: number) => { const full = steps[idx]; return full ? stepText(full) : ""; };
  const showNotes = !!notesEditor || !!run.notes;

  return (
    <div className="rep-wrap">
      <style>{REPORT_CSS}</style>
      <div className="rep-top">
        <div>
          <div className="rep-brand">Matter.Test · Sanity Flow Report</div>
          <h1>{flowName}</h1>
          <div className="rep-meta">
            <b>Site</b> {clientName} ({projectName}) &nbsp;·&nbsp; <b>Devices</b> {vps} &nbsp;·&nbsp; <b>Run</b> {dateTime(run.createdAt)}{dur ? <> &nbsp;·&nbsp; <b>Duration</b> {dur}</> : null}
          </div>
          <div className="rep-verdict" style={{ background: verdict.bg, color: verdict.c }}>● {verdict.t}</div>
        </div>
        {actions ? <div className="no-print" style={{ display: "flex", gap: 8, flex: "none", flexWrap: "wrap", justifyContent: "flex-end" }}>{actions}</div> : null}
      </div>

      <div className="rep-cards">
        <div className="rep-card"><div className="n" style={{ color: "#17703F" }}>{run.summary ? run.summary.devicesPassed : results.filter((v) => v.status === "pass").length}<span style={{ fontSize: 15, color: "#6B7280" }}>/{run.summary ? run.summary.devicesTotal : results.length}</span></div><div className="l">Devices passed</div></div>
        <div className="rep-card"><div className="n">{passed.length}<span style={{ fontSize: 15, color: "#6B7280" }}>/{executed.length}</span></div><div className="l">Steps passed</div></div>
        <div className="rep-card"><div className="n" style={{ color: flaky.length ? "#9A6B00" : undefined }}>{flaky.length}</div><div className="l">Flaky steps</div></div>
        <div className="rep-card"><div className="n" style={{ color: failed.length ? "#B4232A" : undefined }}>{failed.length}</div><div className="l">Failed steps</div></div>
      </div>

      <h2>Results by device</h2>
      {results.length ? results.map((v) => <DeviceBlock key={v.viewport} v={v} steps={steps} assetBase={assetBase} />) : <p className="rep-meta">No device results{run.status === "running" ? " yet — the run is still in progress." : "."}</p>}

      {showNotes ? (
        <>
          <h2>Notes &amp; questions for the client</h2>
          {notesEditor ? <RunNotes projectId={notesEditor.projectId} flowId={notesEditor.flowId} runId={notesEditor.runId} notes={run.notes ?? ""} /> : <div style={{ whiteSpace: "pre-wrap" }}>{run.notes}</div>}
        </>
      ) : null}

      <h2>Findings</h2>
      <div className="rep-find">
        {failed.length === 0 && flaky.length === 0 ? (
          <div className="rep-finding"><span className="rep-sev ok">OK</span><div>No failures or flaky steps in this run.</div></div>
        ) : (
          <>
            {results.flatMap((v) => v.steps.filter((s) => s.status === "fail").map((s) => (
              <div className="rep-finding" key={`f-${v.viewport}-${s.index}`}>
                <span className="rep-sev block">BLOCKER</span>
                <div><div style={{ fontWeight: 600 }}>{SANITY_VIEWPORT_LABEL[v.viewport]}: {stepTextFor(s.index) || s.target}</div><div className="rep-note muted">{s.detail}</div></div>
              </div>
            )))}
            {flaky.length ? (
              <div className="rep-finding"><span className="rep-sev note">NOTE</span>
                <div><div style={{ fontWeight: 600 }}>{flaky.length} flaky step{flaky.length === 1 ? "" : "s"}</div><div className="rep-note muted">Passed only after a retry — worth watching for intermittent slowness.</div></div>
              </div>
            ) : null}
          </>
        )}
      </div>

      <div className="rep-foot">Generated by Matter.Test · Flow “{flowName}” · {dateTime(run.createdAt)} · Steps are matched by visible text/labels; flaky = passed only after a retry; skipped follows the first failure or a device/condition scope.</div>
    </div>
  );
}
