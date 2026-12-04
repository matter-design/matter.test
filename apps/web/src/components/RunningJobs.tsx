"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { progressPercent, type Progress } from "@/components/RunProgress";

export type SidebarJob = { id: string; projectId: string; projectName: string; title: string; kind: string; status: string; startedAt: string | null; finishedAt: string | null; progress: Progress | null };

const active = (j: SidebarJob) => j.status === "queued" || j.status === "running";
const hrefOf = (j: SidebarJob) => (j.kind === "site-check" ? `/projects/${j.projectId}` : `/projects/${j.projectId}/assets`);
const POLL_MS = 3000;

/**
 * "Running now" in the sidebar, on every page: each site check and agent job in flight, with its progress, so the
 * team can get on with other work and see when it's done. Polls while anything runs; when something finishes, the
 * page refreshes so it shows the results.
 */
export function RunningJobs({ initial }: { initial: SidebarJob[] }) {
  const router = useRouter();
  const [jobs, setJobs] = useState(initial);
  const [now, setNow] = useState<number | null>(null);
  const seen = useRef(new Set(initial.filter(active).map((j) => j.id)));

  // A new page render (a job just started, say) brings a fresh list from the server.
  const initialKey = initial.map((j) => `${j.id}:${j.status}`).join(",");
  useEffect(() => {
    setJobs(initial);
    for (const j of initial) if (active(j)) seen.current.add(j.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the jobs' ids and states, not the array
  }, [initialKey]);

  const anyActive = jobs.some(active);
  useEffect(() => {
    setNow(Date.now());
    if (!anyActive) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/jobs", { cache: "no-store" });
        if (!res.ok) return;
        const next = ((await res.json()) as { jobs: SidebarJob[] }).jobs;
        // Something we watched has finished: refresh the page so its results show.
        const finished = next.some((j) => !active(j) && seen.current.has(j.id));
        for (const j of next) if (active(j)) seen.current.add(j.id);
        setJobs(next);
        if (finished) {
          for (const j of next) if (!active(j)) seen.current.delete(j.id);
          router.refresh();
        }
      } catch {
        /* offline for a moment: try again next time */
      }
    }, POLL_MS);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [anyActive, router]);

  if (!jobs.length) return null;
  return (
    <section className="running-jobs" aria-label="Running now">
      <span className="eyebrow">{anyActive ? "Running now" : "Just finished"}</span>
      <ul>
        {jobs.map((j) => {
          const { pct } = progressPercent(j.progress, now);
          const state = j.status === "queued" ? "Queued" : j.status === "running" ? `${Math.round(pct)}%` : j.status === "failed" ? "Failed" : "Done";
          const label = j.status === "queued" ? "Waiting for the job before it" : j.status === "running" ? (j.progress?.label ?? "Starting") : j.status === "failed" ? "Open to see what went wrong" : "View the results";
          return (
            <li key={j.id}>
              <Link href={hrefOf(j)} className="running-job">
                <span className="running-job-head">
                  <span className="running-job-title">{j.title}</span>
                  <span className={`running-job-state${j.status === "failed" ? " is-failed" : ""}`}>{state}</span>
                </span>
                <span className="running-job-project">{j.projectName}</span>
                {active(j) && (
                  <span
                    className={`running-job-bar${j.status === "queued" ? " is-waiting" : ""}`}
                    role="progressbar"
                    aria-label={`${j.title}, ${j.projectName}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={j.status === "running" ? Math.round(pct) : undefined}
                    aria-valuetext={j.status === "running" ? `${Math.round(pct)}%: ${label}` : "Queued"}
                  >
                    <span style={{ width: j.status === "running" ? `${pct}%` : "0%" }} />
                  </span>
                )}
                <span className="running-job-step">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
