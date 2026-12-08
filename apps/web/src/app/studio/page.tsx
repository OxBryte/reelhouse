import Link from "next/link";
import { Badge, Panel, PageHead, Stat } from "@/components/studio/ui";
import { PlaysChart } from "@/components/studio/plays-chart";
import { QueueButton } from "@/components/studio/queue-button";
import { getLibrary, getOverview } from "@/lib/studio";
import { ago, AUDIT_LABEL, bytes, seconds } from "@/lib/studio-format";

export default async function StudioHome() {
  const [o, library] = await Promise.all([getOverview(), getLibrary()]);
  const unconverted = library.filter((r) => r.status === "none" || r.status === "failed").map((r) => r.film.id);
  const online = o.workers.filter((w) => w.online);
  const share = Math.round((o.ready / o.films) * 100);

  return (
    <>
      <PageHead title="Overview" intro="How the catalog, the conversion queue and viewers are doing." action={
        unconverted.length > 0 && <QueueButton ids={unconverted}>Convert {unconverted.length} remaining film{unconverted.length === 1 ? "" : "s"}</QueueButton>
      } />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Streaming" value={`${o.ready} / ${o.films}`} note={`${share}% of films have adaptive streams`} />
        <Stat label="Conversions" value={o.jobs.running + o.jobs.queued} note={`${o.jobs.running} running, ${o.jobs.queued} waiting${o.jobs.failed_day ? `, ${o.jobs.failed_day} failed today` : ""}`} />
        <Stat label="Storage used" value={bytes(o.bytes)} note={o.freeBytes != null ? `${bytes(o.freeBytes)} free on disk` : undefined} />
        <Stat label="Watching this week" value={o.audience.watching} note={`${o.audience.users} accounts, ${o.audience.profiles} profiles (${o.audience.kids} kids)`} />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Panel title="Plays, last 14 days"><PlaysChart days={o.daily} /></Panel>
        <Panel title="Workers" action={<Link href="/studio/jobs" className="text-sm text-dim hover:text-screen">Open queue</Link>}>
          {o.workers.length === 0 ? (
            <p className="text-dim">No worker has run yet. Start one with <code className="rounded bg-black px-1.5 py-0.5 text-screen">npm run worker</code>.</p>
          ) : (
            <ul className="space-y-3">
              {o.workers.map((w) => (
                <li key={w.id} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{w.id}</p>
                    <p className="text-sm text-dim">{w.encoder} · {w.online ? (w.jobId ? "converting" : "idle") : `last seen ${ago(w.seenAt)}`}</p>
                  </div>
                  <Badge tone={w.online ? "green" : "grey"}>{w.online ? "Online" : "Offline"}</Badge>
                </li>
              ))}
            </ul>
          )}
          {o.jobs.avg_seconds != null && <p className="mt-4 border-t border-screen/10 pt-4 text-sm text-dim">A conversion takes {seconds(o.jobs.avg_seconds)} on average, queue time included.</p>}
          {online.length === 0 && o.jobs.queued > 0 && <p className="mt-3 text-sm text-alarm">{o.jobs.queued} job{o.jobs.queued === 1 ? " is" : "s are"} waiting and no worker is online.</p>}
        </Panel>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Most watched">
          {o.top.length === 0 ? <p className="text-dim">Nobody has watched anything yet.</p> : (
            <table className="w-full text-left text-sm">
              <thead className="text-dim"><tr><th className="pb-2 font-medium">Film</th><th className="pb-2 text-right font-medium">Viewers</th><th className="pb-2 text-right font-medium">Finished</th><th className="pb-2 text-right font-medium">Likes</th></tr></thead>
              <tbody className="divide-y divide-screen/10">
                {o.top.map((t) => (
                  <tr key={t.title_id}>
                    <td className="py-2"><Link href={`/studio/films/${t.title_id}`} className="hover:underline">{t.name}</Link></td>
                    <td className="py-2 text-right tabular-nums">{t.viewers}</td>
                    <td className="py-2 text-right tabular-nums">{t.finished}</td>
                    <td className="py-2 text-right tabular-nums">{t.likes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <Panel title="Recent changes" action={<Link href="/studio/activity" className="text-sm text-dim hover:text-screen">See all</Link>}>
          {o.recent.length === 0 ? <p className="text-dim">No changes yet. Edits made in the studio show up here.</p> : (
            <ul className="space-y-3 text-sm">
              {o.recent.map((a) => (
                <li key={a.id} className="flex justify-between gap-4">
                  <span>{AUDIT_LABEL[a.action] ?? a.action}{a.titleId && <> · <Link href={`/studio/films/${a.titleId}`} className="hover:underline">{library.find((r) => r.film.id === a.titleId)?.film.name ?? a.titleId}</Link></>}</span>
                  <span className="shrink-0 text-dim">{ago(a.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
