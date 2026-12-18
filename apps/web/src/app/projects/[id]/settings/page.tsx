import { notFound } from "next/navigation";
import { Shell } from "@/components/Shell";
import { SANITY_VIDEO_MODE_LABEL, WCAG_TARGET_LABEL } from "@mattertest/core";
import { latestSiteCheck, projectWithClient, getProjectSettings } from "@/lib/queries";
import { saveProjectSettings } from "../settings-actions";

export const dynamic = "force-dynamic";

const viewportsLabel = (v: string[]) => (v.length === 2 ? "Both" : v[0] === "desktop" ? "Desktop only" : "Mobile only");

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const { id } = await params;
  const [row, { effective, overrides }, latest] = await Promise.all([projectWithClient(id), getProjectSettings(id), latestSiteCheck(id)]);
  if (!row) notFound();
  const { project, client } = row;
  const saved = (await searchParams).saved === "1";
  const save = saveProjectSettings.bind(null, id);

  const curViewVal = overrides.sanityDefaultViewports ? (overrides.sanityDefaultViewports.length === 2 ? "both" : overrides.sanityDefaultViewports[0]) : "";
  const curShare = overrides.shareLinksEnabled === undefined ? "" : overrides.shareLinksEnabled ? "on" : "off";
  const rowStyle = { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, padding: "14px 0" } as const;

  return (
    <Shell active="project-settings" project={{ id, name: project.name, client: client.name, platform: project.platform, latestRunId: latest?.id }}>
      <div className="page-head"><div><h1>Project settings</h1><p className="muted" style={{ margin: 0 }}>Overrides for {project.name}. Leave on <b>Inherit</b> to use the app-wide default.</p></div></div>
      {saved ? <div className="empty" style={{ borderColor: "var(--ok,#17703F)", color: "var(--ok,#17703F)", marginTop: 14, marginBottom: 0 }}>Project settings saved.</div> : null}

      <form action={save}>
        <section className="panel" style={{ marginTop: 18 }}>
          <div className="section-head"><h2 style={{ fontSize: 16 }}>Sanity flows</h2></div>
          <div className="stack" style={{ gap: 0 }}>
            <div className="list-row" style={rowStyle}>
              <div><b>Default devices</b><div className="small muted">Which viewports a new run targets.</div></div>
              <select name="sanityDefaultViewports" defaultValue={curViewVal} className="input">
                <option value="">Inherit — {viewportsLabel(effective.sanityDefaultViewports)}</option>
                <option value="both">Both</option><option value="desktop">Desktop only</option><option value="mobile">Mobile only</option>
              </select>
            </div>
            <div className="list-row" style={{ ...rowStyle, borderTop: "1px solid var(--rule)" }}>
              <div><b>Screen recording</b><div className="small muted">Capture a video of each run.</div></div>
              <select name="sanityVideoMode" defaultValue={overrides.sanityVideoMode ?? ""} className="input">
                <option value="">Inherit — {SANITY_VIDEO_MODE_LABEL[effective.sanityVideoMode]}</option>
                <option value="off">Off</option><option value="on_failure">On failure</option><option value="always">Always</option>
              </select>
            </div>
            <div className="list-row" style={{ ...rowStyle, borderTop: "1px solid var(--rule)" }}>
              <div><b>Public share links</b><div className="small muted">Allow report links viewable without sign-in.</div></div>
              <select name="shareLinksEnabled" defaultValue={curShare} className="input">
                <option value="">Inherit — {effective.shareLinksEnabled ? "Enabled" : "Disabled"}</option>
                <option value="on">Enabled</option><option value="off">Disabled</option>
              </select>
            </div>
          </div>
        </section>

        <section className="panel" style={{ marginTop: 16 }}>
          <div className="section-head"><h2 style={{ fontSize: 16 }}>Scanning</h2></div>
          <div className="list-row" style={rowStyle}>
            <div><b>Accessibility target</b><div className="small muted">WCAG level findings are graded against.</div></div>
            <select name="wcagTarget" defaultValue={overrides.wcagTarget ?? ""} className="input">
              <option value="">Inherit — {WCAG_TARGET_LABEL[effective.wcagTarget]}</option>
              <option value="2.2-A">{WCAG_TARGET_LABEL["2.2-A"]}</option>
              <option value="2.2-AA">{WCAG_TARGET_LABEL["2.2-AA"]}</option>
              <option value="2.2-AAA">{WCAG_TARGET_LABEL["2.2-AAA"]}</option>
            </select>
          </div>
        </section>

        <div className="row" style={{ marginTop: 18, justifyContent: "flex-end", gap: 8 }}>
          <button type="submit" className="btn btn-dark">Save project settings</button>
        </div>
      </form>
    </Shell>
  );
}
