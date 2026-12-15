"use client";
import { useState } from "react";
import { createSanityRunShareLink, revokeSanityRunShareLink } from "./actions";

/** Create / copy / revoke a public share link for a run's report. */
export function ShareControl({ projectId, flowId, runId, token }: { projectId: string; flowId: string; runId: string; token: string | null }) {
  const create = createSanityRunShareLink.bind(null, projectId, flowId, runId);
  const revoke = revokeSanityRunShareLink.bind(null, projectId, flowId, runId);
  const [copied, setCopied] = useState(false);
  if (!token) return <form action={create}><button type="submit" className="btn btn-outline btn-sm">Create share link</button></form>;
  const url = typeof window !== "undefined" ? `${window.location.origin}/share/sanity/${token}` : `/share/sanity/${token}`;
  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <button type="button" className="btn btn-outline btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard denied */ } }}>
        {copied ? "Copied!" : "Copy share link"}
      </button>
      <form action={revoke}><button type="submit" className="btn btn-outline btn-sm" title="Disable the public link">Revoke</button></form>
    </div>
  );
}
