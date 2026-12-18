"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { appSettings } from "@mattertest/db";
import { SANITY_VIEWPORTS, type AppSettings, type SanityVideoMode, type WcagTarget } from "@mattertest/core";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/server";
import { getAppSettings } from "@/lib/queries";

export async function saveAppSettings(formData: FormData): Promise<void> {
  await requireUser();
  const cur = await getAppSettings();
  const str = (k: string, d: string) => { const v = formData.get(k); return v == null ? d : String(v); };
  const num = (k: string, d: number) => { const v = formData.get(k); const n = v == null || v === "" ? NaN : Number(v); return Number.isFinite(n) ? n : d; };
  const on = (k: string) => formData.get(k) === "on";
  const vps = SANITY_VIEWPORTS.filter((v) => formData.getAll("sanityDefaultViewports").map(String).includes(v));
  const budgetRaw = formData.get("monthlyBudgetUsd");

  const next: AppSettings = {
    extractModel: str("extractModel", cur.extractModel),
    planModel: str("planModel", cur.planModel),
    embeddingsEnabled: on("embeddingsEnabled"),
    monthlyBudgetUsd: budgetRaw == null || String(budgetRaw).trim() === "" ? null : Math.max(0, num("monthlyBudgetUsd", cur.monthlyBudgetUsd ?? 0)),
    wcagTarget: str("wcagTarget", cur.wcagTarget) as WcagTarget,
    crawlConcurrency: Math.max(1, Math.min(16, Math.round(num("crawlConcurrency", cur.crawlConcurrency)))),
    crawlDelayMs: Math.max(0, Math.round(num("crawlDelayMs", cur.crawlDelayMs))),
    crawlUserAgent: str("crawlUserAgent", cur.crawlUserAgent).slice(0, 300),
    sanityDefaultViewports: vps.length ? vps : cur.sanityDefaultViewports,
    sanityVideoMode: str("sanityVideoMode", cur.sanityVideoMode) as SanityVideoMode,
    sanityStepTimeoutMs: Math.max(1, Math.min(120, Math.round(num("sanityStepTimeoutSec", cur.sanityStepTimeoutMs / 1000)))) * 1000,
    sanityGotoTimeoutMs: Math.max(1, Math.min(180, Math.round(num("sanityGotoTimeoutSec", cur.sanityGotoTimeoutMs / 1000)))) * 1000,
    sanityStepRetries: Math.max(0, Math.min(5, Math.round(num("sanityStepRetries", cur.sanityStepRetries)))),
    shareLinksEnabled: on("shareLinksEnabled"),
  };

  await db.insert(appSettings).values({ id: "app", config: next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.id, set: { config: next, updatedAt: new Date() } });
  revalidatePath("/settings");
  redirect("/settings?saved=1");
}
