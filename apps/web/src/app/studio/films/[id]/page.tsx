import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Play } from "lucide-react";
import { runtime } from "@reelhouse/core/format";
import { LANGUAGES } from "@reelhouse/core/media";
import { MarkerEditor } from "@/components/studio/marker-editor";
import { QueueButton } from "@/components/studio/queue-button";
import { SubtitlePanel } from "@/components/studio/subtitle-panel";
import { JobBadge, MediaBadge, Panel } from "@/components/studio/ui";
import { getStream } from "@/lib/media";
import { getFilmStudio } from "@/lib/studio";
import { ago, AUDIT_LABEL, bytes, seconds } from "@/lib/studio-format";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await getFilmStudio((await params).id);
  return { title: data?.film.name ?? "Film" };
}

export default async function StudioFilm({ params }: Props) {
  const { id } = await params;
  const [data, stream] = await Promise.all([getFilmStudio(id), getStream(id, 720)]);
  if (!data) notFound();
  const { film, asset, tracks, markers, jobs, activity } = data;
  const live = jobs.find((j) => j.status === "queued" || j.status === "running");
  const srcFor = (lang: string, auto: boolean) => stream?.subtitles.find((s) => s.id === `${lang}${auto ? "-auto" : ""}`)?.src ?? null;

  return (
    <>
      <Link href="/studio/films" className="mb-4 inline-flex items-center gap-2 text-sm text-dim hover:text-screen"><ArrowLeft size={16} /> Library</Link>
      <header className="mb-6 flex flex-wrap items-center gap-5">
        <div className="relative aspect-video w-44 shrink-0 overflow-hidden rounded-md bg-curtain">
          {film.backdrop && <Image src={film.backdrop} alt="" fill sizes="176px" className="object-cover" />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-extrabold">{film.name}</h1>
            <MediaBadge status={live?.status === "running" ? "processing" : asset?.status ?? "none"} />
          </div>
          <p className="mt-1 text-dim">{film.year} · {runtime(film.duration)} · {film.rating} · <code className="text-sm">{film.id}</code></p>
          <div className="mt-3 flex flex-wrap gap-3">
            {live ? <Link href="/studio/jobs" className="btn btn-soft">Conversion {live.status === "running" ? `running, ${Math.round(live.progress * 100)}%` : "waiting"}</Link>
              : <QueueButton ids={[film.id]}>{asset?.status === "ready" ? "Convert again" : "Convert"}</QueueButton>}
            <Link href={`/watch/${film.id}`} className="btn btn-soft"><Play size={16} fill="currentColor" /> Watch</Link>
            <a href={film.source} target="_blank" rel="noreferrer" className="btn btn-soft"><ExternalLink size={16} /> Source</a>
          </div>
        </div>
      </header>

      <div className="space-y-4">
        <Panel title="Stream">
          {asset?.status === "ready" || (asset && asset.revision > 0) ? (
            <div className="grid gap-6 lg:grid-cols-[1fr_auto]">
              <table className="w-full text-left text-sm">
                <thead className="text-dim"><tr><th className="pb-2 font-medium">Quality</th><th className="pb-2 font-medium">Picture</th><th className="pb-2 text-right font-medium">Video</th><th className="pb-2 text-right font-medium">Audio</th></tr></thead>
                <tbody className="divide-y divide-screen/10">
                  {asset.renditions.map((r) => (
                    <tr key={r.name}><td className="py-2 font-semibold">{r.name}</td><td className="py-2 tabular-nums">{r.width}×{r.height}</td><td className="py-2 text-right tabular-nums">{(r.videoKbps / 1000).toFixed(1)} Mbps</td><td className="py-2 text-right tabular-nums">{r.audioKbps} kbps</td></tr>
                  ))}
                </tbody>
              </table>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-2 text-sm lg:grid-cols-1">
                <div><dt className="text-dim">Size</dt><dd>{bytes(asset.bytes ?? 0)}</dd></div>
                <div><dt className="text-dim">Version</dt><dd>{asset.revision}, made {ago(asset.updatedAt)}</dd></div>
                <div><dt className="text-dim">Scrub pictures</dt><dd>{asset.thumbnails ? "Yes" : "No"}</dd></div>
              </dl>
            </div>
          ) : (
            <p className="text-dim">Not converted yet. Viewers get the original file from the Internet Archive, in one quality, without scrub pictures or skip buttons.</p>
          )}
        </Panel>

        <Panel title="Skip Intro and credits">
          {stream || asset?.duration ? (
            <MarkerEditor titleId={film.id} hls={stream?.hls ?? null} mp4={film.video} duration={asset?.duration ?? film.duration}
              markers={markers ?? { introStart: null, introEnd: null, creditsStart: null }} detected={asset?.detected ?? null} edited={markers?.source === "manual"} />
          ) : (
            <p className="text-dim">Convert the film first. The worker looks for the intro and credits as it goes, and you can adjust them here after.</p>
          )}
        </Panel>

        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Subtitles">
            <SubtitlePanel titleId={film.id} languages={Object.entries(LANGUAGES)}
              tracks={tracks.sort((a, b) => a.label.localeCompare(b.label)).map((t) => ({ lang: t.lang, label: t.label, auto: t.auto, source: t.source, src: srcFor(t.lang, t.auto) }))} />
          </Panel>
          <div className="space-y-4">
            <Panel title="Conversions">
              {jobs.length === 0 ? <p className="text-dim">None yet.</p> : (
                <ul className="space-y-3 text-sm">
                  {jobs.map((j) => (
                    <li key={j.id} className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p>{ago(j.createdAt)}{j.finishedAt && `, took ${seconds((j.finishedAt.getTime() - j.createdAt.getTime()) / 1000)}`}</p>
                        {j.error && <p className="truncate text-alarm" title={j.error}>{j.error}</p>}
                      </div>
                      <JobBadge status={j.status} />
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Changes">
              {activity.length === 0 ? <p className="text-dim">No studio changes to this film yet.</p> : (
                <ul className="space-y-2 text-sm">
                  {activity.map((a) => <li key={a.id} className="flex justify-between gap-3"><span>{AUDIT_LABEL[a.action] ?? a.action} <span className="text-dim">by {a.email}</span></span><span className="shrink-0 text-dim">{ago(a.createdAt)}</span></li>)}
                </ul>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </>
  );
}
