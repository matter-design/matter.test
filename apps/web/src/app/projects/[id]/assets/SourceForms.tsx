"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { addConfluencePage, addLoomSource, addWebLink, attachTranscript, saveInstructions, uploadSource, type FormState } from "./actions";

function Message({ state }: { state: FormState }) {
  if (state.error) return <p className="error" role="alert">{state.error}</p>;
  if (state.ok) return <p className="banner banner-good" role="status" style={{ margin: 0 }}>{state.ok}</p>;
  return null;
}

/** Optional note for the agent about one source, tucked away until someone wants it. */
function NoteField({ id }: { id: string }) {
  return (
    <details className="note-field">
      <summary className="small">Add a note for the agent</summary>
      <div className="field" style={{ marginTop: 6 }}>
        <label htmlFor={id} className="sr-only">Note for the agent about this source</label>
        <textarea id={id} name="note" className="input" maxLength={1000} rows={3} placeholder="e.g. Consolidated from the v1.2 brief, the 12 Nov Loom and the Confluence spec; the Loom wins on shipping." />
      </div>
    </details>
  );
}

/** The project's standing instructions to the agent: what to focus on, skip or prioritise when reading sources and planning. */
export function AgentInstructions({ projectId, value, hasPlan }: { projectId: string; value: string; hasPlan: boolean }) {
  const [state, action, pending] = useActionState(saveInstructions, {});
  const [text, setText] = useState(value);
  const dirty = text.trim() !== value.trim();
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="projectId" value={projectId} />
      <div className="field">
        <label htmlFor="agent-instructions">Instructions for the agent</label>
        <span className="hint small">
          How Claude should read this project&apos;s sources and plan the tests: what to focus on or skip, priorities, terms, test data. It still only uses what the sources say.
        </span>
        <textarea
          id="agent-instructions"
          name="instructions"
          className="input"
          rows={5}
          maxLength={4000}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={"e.g.\n- Focus on checkout and account pages; skip the marketing pages.\n- The AU store only; NZ launches later.\n- Treat anything about payments as P0.\n- Use test cards from the Stripe test docs."}
        />
      </div>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button type="submit" className="btn btn-outline btn-sm" disabled={pending || !dirty}>{pending ? "Saving…" : "Save instructions"}</button>
        <span className="small muted">{text.length}/4000</span>
      </div>
      <Message state={state} />
      {state.ok && hasPlan && !dirty && text.trim() && (
        <span className="small muted">To use them on what&apos;s already here, press <strong>Draft the plan again</strong>, or <strong>Read again</strong> on a source.</span>
      )}
    </form>
  );
}

type SourceKind = "confluence" | "loom" | "file" | "link";

/** What each source type asks for, and the tips shown under "Before you add a source". */
const KINDS: Record<SourceKind, { option: string; cta: string; busy: string; tip: string }> = {
  confluence: {
    option: "Confluence page",
    cta: "Add page",
    busy: "Adding…",
    tip: "It's read with the team's Confluence account, so that account needs access to the space. A folder reads every page in it, up to 50, each as its own source.",
  },
  loom: { option: "Loom video", cta: "Add video", busy: "Adding…", tip: "Public videos are read from Loom. For workspace-only ones you'll be asked for the transcript file." },
  file: { option: "File upload", cta: "Upload", busy: "Uploading…", tip: "Accepted: .pdf, .docx, .md, and transcripts as .vtt, .srt or .txt (in Loom: ⋯ › Download › Transcript)." },
  link: { option: "Other link", cta: "Add link", busy: "Adding…", tip: "The page must open without signing in. For a Google Doc, share it as “Anyone with the link”. For pages behind a login, save them as PDF and upload that instead." },
};

/** Add a source: pick its type, and only that type's field shows. */
export function AddSource({ projectId }: { projectId: string }) {
  const [kind, setKind] = useState<SourceKind>("confluence");
  const [up, upload, uploading] = useActionState(uploadSource, {});
  const [loom, addLoom, addingLoom] = useActionState(addLoomSource, {});
  const [conf, addConf, addingConf] = useActionState(addConfluencePage, {});
  const [web, addWeb, addingWeb] = useActionState(addWebLink, {});
  const form = useRef<HTMLFormElement>(null);
  const run = { confluence: [conf, addConf, addingConf], loom: [loom, addLoom, addingLoom], file: [up, upload, uploading], link: [web, addWeb, addingWeb] } as const;
  const [state, action, pending] = run[kind];
  useEffect(() => void (state.ok && form.current?.reset()), [state]);
  const k = KINDS[kind];

  return (
    <div className="dropzone">
      <form ref={form} action={action} className="stack" style={{ gap: 12 }}>
        <input type="hidden" name="projectId" value={projectId} />
        <div className="field">
          <label htmlFor="source-kind">Add a source</label>
          <select id="source-kind" className="input select" value={kind} onChange={(e) => setKind(e.target.value as SourceKind)}>
            {(Object.keys(KINDS) as SourceKind[]).map((key) => <option key={key} value={key}>{KINDS[key].option}</option>)}
          </select>
        </div>

        {kind === "confluence" && (
          <>
            <div className="field">
              <label htmlFor="source-confluence">Page or folder link</label>
              <input key="confluence" id="source-confluence" name="link" type="url" className="input" required placeholder="https://yoursite.atlassian.net/wiki/…" />
            </div>
            <label className="row small" style={{ gap: 8, alignItems: "center", cursor: "pointer", minHeight: 24 }}>
              <input type="checkbox" name="includeChildren" style={{ width: 18, height: 18, margin: 0 }} />
              Include child pages
            </label>
          </>
        )}
        {kind === "loom" && (
          <div className="field">
            <label htmlFor="source-loom">Share link</label>
            <input key="loom" id="source-loom" name="link" type="url" className="input" required placeholder="https://www.loom.com/share/…" />
          </div>
        )}
        {kind === "file" && (
          <div className="field">
            <label htmlFor="source-file">File</label>
            <input id="source-file" name="file" type="file" required accept=".pdf,.docx,.md,.markdown,.vtt,.srt,.txt" aria-describedby="source-file-hint" />
            <span id="source-file-hint" className="hint small">PDF, Word, Markdown or a transcript. Up to 25 MB.</span>
          </div>
        )}
        {kind === "link" && (
          <div className="field">
            <label htmlFor="source-link">Page link</label>
            <input key="link" id="source-link" name="link" type="url" className="input" required placeholder="https://…" aria-describedby="source-link-hint" />
            <span id="source-link-hint" className="hint small">A public web page or shared Google Doc.</span>
          </div>
        )}

        <NoteField id="source-note" />
        <button type="submit" className="btn btn-outline btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>{pending ? k.busy : k.cta}</button>
        <Message state={state} />
      </form>

      <details className="source-tips small">
        <summary>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
          Before you add a source
        </summary>
        <div className="consolidate-tip stack" style={{ gap: 6, marginTop: 8 }}>
          <span><strong>Consolidate first.</strong> Merge the client&apos;s briefs, calls and tickets into one source, settling duplicates and conflicts. Claude reads each source on its own, so it won&apos;t reconcile several. Use the note for the agent to say what it was consolidated from.</span>
          <span>{k.tip}</span>
        </div>
      </details>
    </div>
  );
}

/** For a Loom source whose transcript couldn't be read: attach the downloaded transcript. */
export function AttachTranscript({ sourceId }: { sourceId: string }) {
  const [state, action, pending] = useActionState(attachTranscript, {});
  return (
    <form action={action} className="stack" style={{ gap: 8, marginTop: 4 }}>
      <input type="hidden" name="sourceId" value={sourceId} />
      <label htmlFor={`tx-${sourceId}`} className="small" style={{ fontWeight: 600 }}>Upload the transcript (in Loom: ⋯ › Download › Transcript)</label>
      <input id={`tx-${sourceId}`} name="file" type="file" required accept=".vtt,.srt,.txt" style={{ font: "inherit", fontSize: 13, maxWidth: "100%" }} />
      <button type="submit" className="btn btn-outline btn-sm" disabled={pending} style={{ alignSelf: "flex-start" }}>{pending ? "Uploading…" : "Attach transcript"}</button>
      <Message state={state} />
    </form>
  );
}

export { AutoRefresh } from "@/components/AutoRefresh";
