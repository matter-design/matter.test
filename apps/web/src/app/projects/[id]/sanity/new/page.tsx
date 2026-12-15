import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { latestSiteCheck, projectEnvironments, projectWithClient } from "@/lib/queries";
import { createSanityFlow } from "../actions";

export const dynamic = "force-dynamic";

const EXAMPLE = `1. Go to the home page
2. Open the first product and click "Add to cart"
3. Go to the cart and check it shows 1 item
4. Click "Checkout"
5. Fill "Email" with qa.bot@matter.test and click "Continue"
6. Check the page shows "Shipping"`;

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { id } = await params;
  const { error } = await searchParams;
  const [row, envs, latest] = await Promise.all([projectWithClient(id), projectEnvironments(id), latestSiteCheck(id)]);
  if (!row) notFound();
  const { project, client } = row;
  const create = createSanityFlow.bind(null, id);
  return (
    <Shell active="sanity" project={{ id, name: project.name, client: client.name, platform: project.platform, latestRunId: latest?.id }}>
      <div className="page-head"><div>
        <span className="crumbs"><Link href="/">Projects</Link> / <Link href={`/projects/${id}`}>{project.name}</Link> / <Link href={`/projects/${id}/sanity`}>Sanity flows</Link> / New</span>
        <h1>New sanity flow</h1>
        <p className="muted">Describe the flow in plain English — pages to visit, buttons to click, what to check. Claude turns it into runnable steps you can edit.</p>
      </div></div>

      {error ? <div className="empty" style={{ borderColor: "var(--crit)", color: "var(--crit)", marginTop: 16 }}>{error}</div> : null}

      <form action={create} className="panel" style={{ display: "flex", flexDirection: "column", gap: 16, maxWidth: 720, marginTop: 16 }}>
        <div className="field"><label htmlFor="name" className="label">Flow name</label><input id="name" name="name" className="input" placeholder="Guest checkout — add to cart" required /></div>
        <div className="field">
          <label htmlFor="environmentId" className="label">Environment</label>
          <select id="environmentId" name="environmentId" className="input select" required defaultValue={envs[0]?.id ?? ""}>
            {envs.length === 0 ? <option value="">No environments — add one first</option> : envs.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="source" className="label">Instructions</label>
          <textarea id="source" name="source" className="input" rows={10} defaultValue={EXAMPLE} />
          <span className="hint">One step per line. Refer to buttons and fields by what they say on screen.</span>
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <button type="submit" className="btn btn-dark" disabled={envs.length === 0}>Create &amp; compile</button>
          <span className="small muted">Compiling is a one-time ~$0.01 model call. Runs are free.</span>
        </div>
      </form>
    </Shell>
  );
}
