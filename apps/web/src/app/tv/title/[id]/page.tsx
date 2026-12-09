import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Play, RotateCcw } from "lucide-react";
import { filmsFor, getFilm } from "@reelhouse/core/catalog";
import { runtime } from "@reelhouse/core/format";
import { TvRowView } from "@/components/tv/tv-card";
import { TvListButton } from "@/components/tv/tv-list-button";
import { TvScreen } from "@/components/tv/tv-screen";
import { getTitleRecs } from "@/lib/recommend";
import { getTitleState } from "@/lib/titles";
import { requireTvViewer, tvItem } from "@/lib/tv";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getFilm((await params).id)?.name ?? "Not found" };
}

export default async function TvTitle({ params }: Props) {
  const [{ id }, { profile, access }] = await Promise.all([params, requireTvViewer()]);
  if (!access.ok) redirect("/tv");
  const film = filmsFor(profile.kids).find((f) => f.id === id);
  if (!film) notFound();
  const [state, recs] = await Promise.all([getTitleState(profile.id, id), getTitleRecs(profile.id, id, profile.kids)]);
  const more = (recs?.similar ?? []).flatMap((t) => { const f = getFilm(t.id); return f ? [tvItem(f)] : []; });
  const resume = state.position > 0;
  return (
    <TvScreen back="/tv" className="relative min-h-dvh">
      {film.backdrop && <Image src={film.backdrop} alt="" fill sizes="100vw" priority className="object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-r from-black via-black/75 to-black/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0b] via-transparent to-transparent" />
      <main className="relative flex min-h-dvh flex-col justify-end">
        <div className="max-w-[50vw] px-[4vw]">
          <h1 className="font-mark text-[5vw] leading-none tracking-wide">{film.name}</h1>
          <p className="mt-[1vw] flex flex-wrap gap-[1vw] text-[1.3vw] text-white/80">
            {recs?.match != null && <span className="font-semibold text-green-400">{recs.match}% match</span>}
            <span>{film.year}</span><span className="rounded border border-white/40 px-[0.4vw]">{film.rating}</span>
            <span>{runtime(film.duration)}</span><span>{film.genres.join(" · ")}</span>
          </p>
          <p className="mt-[1vw] text-[1.35vw] leading-snug text-white/90">{film.synopsis}</p>
          {recs?.why && <p className="mt-[0.6vw] text-[1.1vw] text-white/60">{recs.why}</p>}
          <div className="mt-[2vw] flex gap-[1vw]">
            <Link href={`/watch/${film.id}?from=tv`} data-tv data-tv-autofocus className="tv-button">
              <Play className="size-[1.5vw]" fill="currentColor" /> {resume ? `Resume from ${runtime(state.position)}` : "Play"}
            </Link>
            {resume && <Link href={`/watch/${film.id}?from=tv&t=0`} data-tv className="tv-button"><RotateCcw className="size-[1.4vw]" /> Start over</Link>}
            <TvListButton id={film.id} initial={state.inList} />
          </div>
        </div>
        {more.length > 0 && <div className="pb-[3vw] pt-[2vw]"><TvRowView id="more" name="More like this" items={more} /></div>}
      </main>
    </TvScreen>
  );
}
