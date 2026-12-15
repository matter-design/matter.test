import { notFound } from "next/navigation";
import { sanityRunByShareToken } from "@/lib/queries";
import { ReportView } from "../../../projects/[id]/sanity/ReportView";
import { PrintButton } from "../../../projects/[id]/sanity/PrintButton";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const data = await sanityRunByShareToken(token);
  if (!data) notFound();
  const r = data.run;
  return (
    <ReportView
      flowName={data.flowName}
      projectName={data.projectName}
      clientName={data.clientName}
      run={r}
      steps={data.steps ?? []}
      assetBase={`/share/sanity/${token}`}
      actions={<PrintButton />}
    />
  );
}
