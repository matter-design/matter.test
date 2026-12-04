"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Refresh the page every few seconds while a job (a site check, an ingest or a plan) is in flight. */
export function AutoRefresh({ active, everyMs = 3000 }: { active: boolean; everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(t);
  }, [active, everyMs, router]);
  return null;
}
