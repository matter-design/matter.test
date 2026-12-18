"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { projects } from "@mattertest/db";
import type { ProjectSettings, SanityVideoMode, WcagTarget } from "@mattertest/core";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/server";

/** Save a project's overrides of app settings. An empty value means "inherit the app default" (key omitted). */
export async function saveProjectSettings(projectId: string, formData: FormData): Promise<void> {
  await requireUser();
  const overrides: ProjectSettings = {};

  const vm = String(formData.get("sanityVideoMode") ?? "");
  if (vm === "off" || vm === "on_failure" || vm === "always") overrides.sanityVideoMode = vm as SanityVideoMode;

  const wc = String(formData.get("wcagTarget") ?? "");
  if (wc === "2.2-A" || wc === "2.2-AA" || wc === "2.2-AAA") overrides.wcagTarget = wc as WcagTarget;

  const sl = String(formData.get("shareLinksEnabled") ?? "");
  if (sl === "on") overrides.shareLinksEnabled = true;
  else if (sl === "off") overrides.shareLinksEnabled = false;

  const dv = String(formData.get("sanityDefaultViewports") ?? "");
  if (dv === "both") overrides.sanityDefaultViewports = ["desktop", "mobile"];
  else if (dv === "desktop") overrides.sanityDefaultViewports = ["desktop"];
  else if (dv === "mobile") overrides.sanityDefaultViewports = ["mobile"];

  await db.update(projects).set({ settings: overrides }).where(eq(projects.id, projectId));
  const dest = `/projects/${projectId}/settings`;
  revalidatePath(dest);
  redirect(`${dest}?saved=1`);
}
