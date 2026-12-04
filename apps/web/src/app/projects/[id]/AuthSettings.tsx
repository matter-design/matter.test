"use client";

import { useActionState, useState } from "react";
import { captureSession, clearAuthProfile, type AuthState } from "@/app/actions";
import { timeAgo } from "@/lib/format";

type EnvAuth = { id: string; name: string; capturedAt: Date | null };

function EnvRow({ env }: { env: EnvAuth }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(captureSession, {});
  const [open, setOpen] = useState(false);
  const name = env.name ? env.name[0]!.toUpperCase() + env.name.slice(1) : env.name;
  return (
    <div className="stack" style={{ gap: 8, padding: "12px 0", borderTop: "1px solid var(--rule)" }}>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
        <span><strong>{name}</strong> <span className="small muted">{env.capturedAt ? `· session captured ${timeAgo(env.capturedAt)}` : "· no session (crawls logged out)"}</span></span>
        <span className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => setOpen((o) => !o)}>{env.capturedAt ? "Replace session" : "Add session"}</button>
          {env.capturedAt && (
            <form action={clearAuthProfile}>
              <input type="hidden" name="environmentId" value={env.id} />
              <button type="submit" className="btn btn-outline btn-sm" style={{ color: "#B3261E" }}>Remove</button>
            </form>
          )}
        </span>
      </div>
      {open && (
        <form action={action} className="stack" style={{ gap: 6 }}>
          <input type="hidden" name="environmentId" value={env.id} />
          <textarea name="storageState" className="input" rows={5} placeholder={'Paste a Playwright storageState JSON: { "cookies": [...], "origins": [...] }'} spellCheck={false} style={{ fontFamily: "ui-monospace, monospace", fontSize: 12 }} />
          <div className="row" style={{ gap: 10, alignItems: "center" }}>
            <button type="submit" className="btn btn-secondary btn-sm" disabled={pending}>{pending ? "Saving…" : "Save session"}</button>
            {state.error && <span className="small bad">{state.error}</span>}
            {state.ok && <span className="small" style={{ color: "#17703F" }}>{state.ok}</span>}
          </div>
        </form>
      )}
    </div>
  );
}

/** Per-environment signed-in sessions, so checks can crawl member-only pages. */
export function AuthSettings({ environments }: { environments: EnvAuth[] }) {
  return (
    <section className="panel">
      <div className="section-head"><h2 style={{ fontSize: 16 }}>Authentication</h2></div>
      <p className="small muted" style={{ marginTop: 0, lineHeight: 1.5, maxWidth: 820 }}>
        Give an environment a signed-in session so checks can reach member-only pages. Capture it with Playwright
        (<code>context.storageState()</code>, or <code>npx playwright codegen --save-storage=state.json</code>) and paste the JSON.
        It is encrypted at rest and never shown again. Side effects stay off, so a signed-in crawl still won&apos;t place orders or submit forms.
      </p>
      <details style={{ marginBottom: 6 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13 }}>How to capture a session</summary>
        <ol className="small muted" style={{ margin: "8px 0 0", paddingLeft: 20, lineHeight: 1.6, maxWidth: 820 }}>
          <li>In a terminal at the project root, run <code>node packages/checks/capture-session.mjs https://yoursite.com/login</code> (or <code>npx playwright codegen https://yoursite.com --save-storage=state.json</code>).</li>
          <li>A browser window opens &mdash; sign in to your <strong>test</strong> account.</li>
          <li>Return to the terminal and press <strong>Enter</strong> (or close the codegen window) to capture.</li>
          <li>It writes <code>state.json</code> and prints the session JSON.</li>
          <li>Click <strong>Add session</strong> for this environment below, paste the JSON, and Save.</li>
          <li>Re-capture whenever checks start coming back logged out &mdash; the session has expired.</li>
        </ol>
      </details>
      {environments.length === 0 && <p className="muted" style={{ margin: 0 }}>Add an environment first.</p>}
      {environments.map((e) => <EnvRow key={e.id} env={e} />)}
    </section>
  );
}
