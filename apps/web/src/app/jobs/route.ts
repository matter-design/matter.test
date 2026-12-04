import { currentUser } from "@/lib/auth";
import { activeJobs } from "@/lib/queries";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** What's running now, for the sidebar's "Running now" list, which polls this while anything is in flight. */
export async function GET() {
  if (!(await currentUser())) return new Response("Sign in required", { status: 401 });
  const jobs = await activeJobs();
  return Response.json({ jobs }, { headers: { "cache-control": "no-store" } });
}
