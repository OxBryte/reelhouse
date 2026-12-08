import { requireAdmin } from "@/lib/session";
import { getJobs, getWorkers } from "@/lib/studio";

const FILTERS = new Set(["active", "failed", "all"]);

/** Polled by the conversions page for live progress. */
export async function GET(req: Request) {
  await requireAdmin();
  const f = new URL(req.url).searchParams.get("filter") ?? "all";
  const filter = (FILTERS.has(f) ? f : "all") as "active" | "failed" | "all";
  const [jobs, workers] = await Promise.all([getJobs(filter), getWorkers()]);
  return Response.json({ jobs, workers }, { headers: { "Cache-Control": "no-store" } });
}
