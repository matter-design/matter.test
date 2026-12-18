import Link from "next/link";
import { SANITY_VIEWPORTS, SANITY_VIEWPORT_LABEL, SANITY_VIDEO_MODE_LABEL, WCAG_TARGET_LABEL, type SanityVideoMode, type WcagTarget } from "@mattertest/core";
import { getAppSettings } from "@/lib/queries";
import { saveAppSettings } from "./actions";

export const dynamic = "force-dynamic";

const MODELS = [
  { v: "claude-opus-5-5", l: "Claude Opus 5.5 · $4 / $20 per M" },
  { v: "claude-sonnet-5-5", l: "Claude Sonnet 5.5 · $2 / $10 per M" },
  { v: "claude-haiku-5-5", l: "Claude Haiku 5.5" },
];
function ModelSelect({ name, value }: { name: string; value: string }) {
  const opts = MODELS.some((m) => m.v === value) ? MODELS : [{ v: value, l: value }, ...MODELS];
  return <select name={name} defaultValue={value} className="s-input">{opts.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}</select>;
}

export default async function Page({ searchParams }: { searchParams: Promise<{ saved?: string }> }) {
  const s = await getAppSettings();
  const saved = (await searchParams).saved === "1";

  return (
    <div className="s-wrap">
      <style>{`
        .s-wrap{max-width:860px;margin:0 auto;padding:32px 28px 90px;color:#14171F;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,Helvetica,Arial,sans-serif}
        .s-wrap h1{font-size:23px;margin:4px 0 2px;letter-spacing:-.3px}
        .s-crumb{font-size:13px;color:#6B7280}.s-crumb a{color:#2C5BE0;text-decoration:none}
        .s-sub{color:#6B7280;margin-bottom:18px}
        .s-saved{background:#E8F5ED;color:#17703F;border:1px solid #BfE4CC;border-radius:9px;padding:9px 14px;margin-bottom:16px;font-weight:600;font-size:13px}
        .s-card{background:#fff;border:1px solid #E7E8EC;border-radius:12px;margin-bottom:18px;overflow:hidden}
        .s-card>h2{margin:0;font-size:15px;padding:14px 18px;border-bottom:1px solid #E7E8EC}
        .s-chip{font-size:10px;font-weight:700;letter-spacing:.3px;padding:2px 7px;border-radius:5px;margin-left:8px;vertical-align:2px;background:#EAF0FF;color:#2C5BE0}
        .s-chip.proj{background:#E8F5ED;color:#17703F}.s-chip.env{background:#FBF3E2;color:#9A6B00}
        .s-row{display:flex;gap:18px;align-items:flex-start;justify-content:space-between;padding:14px 18px;border-top:1px solid #F0F1F4}
        .s-row:first-of-type{border-top:none}
        .s-lab{max-width:430px}.s-lab b{font-weight:600;display:block}.s-lab span{color:#6B7280;font-size:12.5px}
        .s-ctl{flex:none;display:flex;gap:8px;align-items:center}
        .s-input{font:inherit;border:1px solid #E7E8EC;border-radius:8px;padding:8px 10px;background:#fff;min-width:150px}
        input.s-num{width:88px;min-width:0;text-align:right}
        .s-seg label{border:1px solid #E7E8EC;border-left:0;padding:7px 12px;cursor:pointer;background:#fff;font-size:13px;color:#6B7280}
        .s-seg label:first-child{border-left:1px solid #E7E8EC;border-radius:8px 0 0 8px}
        .s-seg label:last-child{border-radius:0 8px 8px 0}
        .s-seg input{display:none}.s-seg input:checked+span{}
        .s-seg label:has(input:checked){background:#2C5BE0;color:#fff;font-weight:600;border-color:#2C5BE0}
        .s-check{display:flex;gap:7px;align-items:center;font-size:13px}
        .s-note{font-size:11.5px;color:#9A6B00}
        .s-unit{color:#6B7280;font-size:12.5px}
        .s-bar{position:sticky;bottom:0;background:#fff;border:1px solid #E7E8EC;border-radius:12px;padding:12px 16px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 6px 20px rgba(0,0,0,.07);margin-top:8px}
        .s-btn{font:inherit;font-size:13px;font-weight:600;border:1px solid #E7E8EC;background:#fff;border-radius:8px;padding:9px 16px;cursor:pointer}
        .s-btn.primary{background:#14171F;color:#fff;border-color:#14171F}
      `}</style>

      <div className="s-crumb"><Link href="/">Projects</Link> / Settings</div>
      <h1>App settings</h1>
      <p className="s-sub">Instance-wide defaults. Values marked <span className="s-chip proj">PROJECT</span> / <span className="s-chip env">ENVIRONMENT</span> can be overridden per project; those overrides live under each project.</p>
      {saved ? <div className="s-saved">Settings saved.</div> : null}

      <form action={saveAppSettings}>
        <section className="s-card">
          <h2>AI &amp; budget</h2>
          <div className="s-row"><div className="s-lab"><b>Extraction model</b><span>Reads client docs and classifies requirements.</span></div><div className="s-ctl"><ModelSelect name="extractModel" value={s.extractModel} /></div></div>
          <div className="s-row"><div className="s-lab"><b>Planning model</b><span>Generates test plans — the main cost centre.</span></div><div className="s-ctl"><ModelSelect name="planModel" value={s.planModel} /></div></div>
          <div className="s-row"><div className="s-lab"><b>Embeddings</b><span>Local vectors (free, on the worker) that trim large source sets to the most relevant passages before planning — cheaper, same coverage. Off sends fuller source text to the model.</span></div><div className="s-ctl"><label className="s-check"><input type="checkbox" name="embeddingsEnabled" defaultChecked={s.embeddingsEnabled} /> Enabled</label></div></div>
          <div className="s-row"><div className="s-lab"><b>Monthly budget cap</b><span>Pause paid drafting once this month's spend is reached. Blank = no cap.</span></div><div className="s-ctl"><span className="s-unit">$</span><input className="s-input s-num" type="number" name="monthlyBudgetUsd" min="0" step="1" defaultValue={s.monthlyBudgetUsd ?? ""} placeholder="none" /></div></div>
        </section>

        <section className="s-card">
          <h2>Scanning</h2>
          <div className="s-row"><div className="s-lab"><b>Accessibility target</b><span>WCAG level findings are graded against.</span></div><div className="s-ctl"><select name="wcagTarget" defaultValue={s.wcagTarget} className="s-input">{(Object.keys(WCAG_TARGET_LABEL) as WcagTarget[]).map((k) => <option key={k} value={k}>{WCAG_TARGET_LABEL[k]}</option>)}</select></div></div>
          <div className="s-row"><div className="s-lab"><b>Crawl concurrency</b><span>Parallel page fetches per site check (politeness).</span></div><div className="s-ctl"><input className="s-input s-num" type="number" name="crawlConcurrency" min="1" max="16" defaultValue={s.crawlConcurrency} /><span className="s-unit">workers</span></div></div>
          <div className="s-row"><div className="s-lab"><b>Crawl delay</b><span>Pause between requests to the target site.</span></div><div className="s-ctl"><input className="s-input s-num" type="number" name="crawlDelayMs" min="0" step="50" defaultValue={s.crawlDelayMs} /><span className="s-unit">ms</span></div></div>
          <div className="s-row"><div className="s-lab"><b>Crawl user-agent</b><span>Sent on crawl + sanity requests. Blank = Chromium default.</span></div><div className="s-ctl"><input className="s-input" type="text" name="crawlUserAgent" defaultValue={s.crawlUserAgent} placeholder="(default)" style={{ minWidth: 240 }} /></div></div>
        </section>

        <section className="s-card">
          <h2>Sanity flows</h2>
          <div className="s-row"><div className="s-lab"><b>Default devices <span className="s-chip proj">PROJECT</span></b><span>Which viewports a new run targets by default.</span></div><div className="s-ctl" style={{ gap: 14 }}>{SANITY_VIEWPORTS.map((v) => <label key={v} className="s-check"><input type="checkbox" name="sanityDefaultViewports" value={v} defaultChecked={s.sanityDefaultViewports.includes(v)} /> {SANITY_VIEWPORT_LABEL[v]}</label>)}</div></div>
          <div className="s-row"><div className="s-lab"><b>Screen recording <span className="s-chip proj">PROJECT</span></b><span>Capture a video of each run.</span></div><div className="s-ctl s-seg">{(Object.keys(SANITY_VIDEO_MODE_LABEL) as SanityVideoMode[]).map((m) => <label key={m}><input type="radio" name="sanityVideoMode" value={m} defaultChecked={s.sanityVideoMode === m} /><span>{SANITY_VIDEO_MODE_LABEL[m]}</span></label>)}</div></div>
          <div className="s-row"><div className="s-lab"><b>Step timeout</b><span>How long to wait for an element / action before a step fails.</span></div><div className="s-ctl"><input className="s-input s-num" type="number" name="sanityStepTimeoutSec" min="1" max="120" defaultValue={Math.round(s.sanityStepTimeoutMs / 1000)} /><span className="s-unit">s</span></div></div>
          <div className="s-row"><div className="s-lab"><b>Navigation timeout</b><span>How long to wait for a page to load.</span></div><div className="s-ctl"><input className="s-input s-num" type="number" name="sanityGotoTimeoutSec" min="1" max="180" defaultValue={Math.round(s.sanityGotoTimeoutMs / 1000)} /><span className="s-unit">s</span></div></div>
          <div className="s-row"><div className="s-lab"><b>Retries per step</b><span>Extra attempts for a flaky step before failing it.</span></div><div className="s-ctl"><input className="s-input s-num" type="number" name="sanityStepRetries" min="0" max="5" defaultValue={s.sanityStepRetries} /></div></div>
          <div className="s-row"><div className="s-lab"><b>Public share links</b><span>Allow report links viewable without sign-in (revocable per run).</span></div><div className="s-ctl"><label className="s-check"><input type="checkbox" name="shareLinksEnabled" defaultChecked={s.shareLinksEnabled} /> Enabled</label></div></div>
        </section>

        <div className="s-bar">
          <span className="s-sub" style={{ margin: 0 }}>Applies to all projects unless overridden per project.</span>
          <div style={{ display: "flex", gap: 8 }}><Link href="/" className="s-btn">Cancel</Link><button type="submit" className="s-btn primary">Save changes</button></div>
        </div>
      </form>
    </div>
  );
}
