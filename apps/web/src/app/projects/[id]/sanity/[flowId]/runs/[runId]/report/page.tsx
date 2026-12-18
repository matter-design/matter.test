import Link from "next/link";
import { notFound } from "next/navigation";
import { getProjectSettings, projectWithClient, sanityFlow, sanityRun } from "@/lib/queries";
import { ReportView } from "../../../../ReportView";
import { PrintButton } from "../../../../PrintButton";
import { ShareControl } from "../../../../ShareControl";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string; flowId: string; runId: string }> }) {
  const { id, flowId, runId } = await params;
  const [row, run, flowRow, projCfg] = await Promise.all([projectWithClient(id), sanityRun(runId), sanityFlow(flowId), getProjectSettings(id)]);
  if (!row || !run || run.projectId !== id || run.flowId !== flowId) notFound();
  const { project, client } = row;
  const r = run.run;
  return (
    <ReportView
      flowName={run.flowName}
      projectName={project.name}
      clientName={client.name}
      run={r}
      steps={flowRow?.flow.steps ?? []}
      assetBase={`/sanity-runs/${runId}`}
      notesEditor={{ projectId: id, flowId, runId }}
      actions={<>
        <Link href={`/projects/${id}/sanity/${flowId}/runs/${runId}`} className="btn btn-outline btn-sm">Back to run</Link>
        {projCfg.effective.shareLinksEnabled ? <ShareControl projectId={id} flowId={flowId} runId={runId} token={r.shareToken ?? null} /> : null}
        <PrintButton />
      </>}
    />
  );
}
