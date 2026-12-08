"use client";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import type { JobRow, WorkerRow } from "@/lib/studio";
import { cancelJob, retryJob, type StudioResult } from "@/lib/studio-actions";
import { ago, seconds } from "@/lib/studio-format";
import { Badge, JobBadge, Meter } from "./ui";

type Feed = { jobs: JobRow[]; workers: WorkerRow[] };
type Filter = "active" | "failed" | "all";
const STEP: Record<string, string> = {
  starting: "Starting", probe: "Reading the source", encode: "Encoding qualities", analyse: "Scrub pictures and markers",
  subtitles: "Fetching subtitles", publish: "Publishing", done: "Done",
};

/** Dates arrive from the feed as strings. */
const revive = (f: Feed): Feed => ({
  jobs: f.jobs.map((j) => ({ ...j, createdAt: new Date(j.createdAt), finishedAt: j.finishedAt && new Date(j.finishedAt), heartbeatAt: j.heartbeatAt && new Date(j.heartbeatAt), runAfter: new Date(j.runAfter) })),
  workers: f.workers.map((w) => ({ ...w, startedAt: new Date(w.startedAt), seenAt: new Date(w.seenAt) })),
});

export function LiveJobs({ initial, filter: start }: { initial: Feed; filter: Filter }) {
  const [feed, setFeed] = useState(initial);
  const [filter, setFilter] = useState<Filter>(start);
  const [now, setNow] = useState(() => Date.now());
  const [pending, startAction] = useTransition();
  const [message, setMessage] = useState<StudioResult | null>(null);
  const busy = feed.jobs.some((j) => j.status === "running" || j.status === "queued");

  // Every 2 s while something is happening, every 15 s otherwise; paused while the tab is hidden.
  useEffect(() => {
    let stop = false;
    const load = async () => {
      if (document.visibilityState === "hidden") return;
      const r = await fetch(`/studio/jobs/feed?filter=${filter}`, { cache: "no-store" }).catch(() => null);
      if (!stop && r?.ok) { setFeed(revive(await r.json())); setNow(Date.now()); }
    };
    void load();
    const t = setInterval(load, busy ? 2000 : 15000);
    // Catch up straight away when the viewer comes back to the tab.
    const onShow = () => { if (document.visibilityState === "visible") void load(); };
    document.addEventListener("visibilitychange", onShow);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onShow); };
  }, [filter, busy]);

  const act = (fn: () => Promise<StudioResult>) => startAction(async () => {
    setMessage(await fn());
    const r = await fetch(`/studio/jobs/feed?filter=${filter}`, { cache: "no-store" });
    if (r.ok) setFeed(revive(await r.json()));
  });

  const online = feed.workers.filter((w) => w.online);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-lg bg-velvet p-4 ring-1 ring-screen/10">
        <span className={`size-2.5 rounded-full ${online.length ? "animate-pulse bg-emerald-400" : "bg-screen/30"}`} aria-hidden />
        <p className="font-medium">{online.length ? `${online.length} worker${online.length === 1 ? "" : "s"} online` : "No workers online"}</p>
        <p className="text-sm text-dim">
          {online.length ? online.map((w) => `${w.id} (${w.encoder}, ${w.jobId ? "busy" : "idle"})`).join(", ")
            : <>Jobs wait until one starts. Run <code className="rounded bg-black px-1.5 py-0.5 text-screen">npm run worker</code>.</>}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex gap-1.5" role="group" aria-label="Show">
          {(["active", "failed", "all"] as const).map((f) => (
            <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}
              className={`min-h-9 rounded-full px-3.5 text-sm font-medium capitalize ring-1 ring-inset ${filter === f ? "bg-screen text-black ring-screen" : "text-dim ring-screen/20 hover:text-screen"}`}>
              {f === "failed" ? "Failed or cancelled" : f}
            </button>
          ))}
        </div>
        <p role="status" className={`text-sm ${message?.error ? "text-alarm" : "text-dim"}`}>{message?.error ?? message?.ok}</p>
      </div>

      <div className="overflow-x-auto rounded-lg ring-1 ring-screen/10">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="bg-velvet text-dim">
            <tr><th className="p-3 font-medium">Film</th><th className="p-3 font-medium">Status</th><th className="w-72 p-3 font-medium">Progress</th><th className="p-3 font-medium">Tries</th><th className="p-3 font-medium">Time</th><th className="p-3"><span className="sr-only">Actions</span></th></tr>
          </thead>
          <tbody className="divide-y divide-screen/10">
            {feed.jobs.map((j) => {
              const ran = (j.finishedAt?.getTime() ?? now) - j.createdAt.getTime();
              const waitingRetry = j.status === "queued" && j.runAfter.getTime() > now;
              return (
                <tr key={j.id} className="align-top">
                  <td className="p-3"><Link href={`/studio/films/${j.titleId}`} className="font-semibold hover:underline">{j.name}</Link><p className="text-dim">{ago(j.createdAt, now)}</p></td>
                  <td className="p-3"><JobBadge status={j.status} />{waitingRetry && <p className="mt-1 text-xs text-dim">retry {ago(j.runAfter, now).replace(" ago", "")}</p>}</td>
                  <td className="p-3">
                    {j.status === "running" ? (
                      <div className="space-y-1.5">
                        <div className="flex justify-between gap-2"><span>{STEP[j.step ?? ""] ?? j.step}</span><span className="tabular-nums text-dim">{Math.round(j.progress * 100)}%</span></div>
                        <Meter value={j.progress} tone="sky" />
                        {j.lockedBy && <p className="truncate text-xs text-dim">on {j.lockedBy}</p>}
                      </div>
                    ) : j.error ? <p className="line-clamp-2 text-alarm" title={j.error}>{j.error}</p> : <span className="text-dim">{j.status === "done" ? "Published" : "Waiting for a worker"}</span>}
                  </td>
                  <td className="p-3 tabular-nums text-dim">{j.attempts} / {j.maxAttempts}</td>
                  <td className="p-3 tabular-nums text-dim">{j.status === "queued" ? "—" : seconds(ran / 1000)}</td>
                  <td className="p-3 text-right">
                    {(j.status === "queued" || j.status === "running") && <button disabled={pending} onClick={() => act(() => cancelJob(j.id))} className="btn btn-soft !min-h-9 text-sm">Cancel</button>}
                    {(j.status === "failed" || j.status === "cancelled") && <button disabled={pending} onClick={() => act(() => retryJob(j.id))} className="btn btn-soft !min-h-9 text-sm">Retry</button>}
                  </td>
                </tr>
              );
            })}
            {!feed.jobs.length && <tr><td colSpan={6} className="p-10 text-center text-dim">{filter === "active" ? "Nothing converting right now." : filter === "failed" ? "No failures. Nice." : "No conversions yet."}</td></tr>}
          </tbody>
        </table>
      </div>
      {feed.workers.some((w) => !w.online) && (
        <p className="text-sm text-dim">Offline: {feed.workers.filter((w) => !w.online).map((w) => <Badge key={w.id} tone="grey">{w.id}, {ago(w.seenAt, now)}</Badge>)}</p>
      )}
    </div>
  );
}
