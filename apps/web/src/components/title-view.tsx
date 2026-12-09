import { ExternalLink, Play } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { runtime } from "@reelhouse/core/format";
import { requireProfile } from "@/lib/session";
import { getTitleRecs } from "@/lib/recommend";
import { getDetail, getTitleState } from "@/lib/titles";
import { Card } from "./card";
import { Still } from "./still";
import { WatchTogether } from "./party/watch-together";
import { ListButton, RateButtons } from "./title-buttons";

export async function TitleView({ id, modal = false }: { id: string; modal?: boolean }) {
  const profile = await requireProfile();
  const [found, state, recs] = await Promise.all([getDetail(id, profile.kids), getTitleState(profile.id, id), getTitleRecs(profile.id, id, profile.kids)]);
  if (!found) notFound();
  const title = recs ? { ...found, similar: recs.similar } : found;
  const left = title.duration ? title.duration - state.position : 0;
  const Heading = modal ? "h2" : "h1";
  const heading = <Heading id="title-name" className="max-w-[14ch] text-4xl font-black drop-shadow-lg sm:text-6xl">{title.name}</Heading>;
  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      {title.kind === "film" && (
        <Link className="btn btn-play mr-1 !px-7" href={`/watch/${title.id}`}>
          <Play size={22} fill="currentColor" /> {state.position ? `Resume, ${runtime(left)} left` : "Play"}
        </Link>
      )}
      {title.kind === "film" && !profile.kids && <WatchTogether id={title.id} />}
      <ListButton id={title.id} />
      <RateButtons id={title.id} initial={state.rating} />
    </div>
  );
  return (
    <article>
      <div className="relative aspect-video max-h-[62vh] w-full overflow-hidden bg-velvet">
        {title.trailerKey ? (
          <iframe
            className="absolute inset-0 size-full" title={`${title.name} trailer`} allow="fullscreen; encrypted-media; picture-in-picture"
            src={`https://www.youtube-nocookie.com/embed/${title.trailerKey}?rel=0`}
          />
        ) : (
          <>
            <Still title={title} sizes="1000px" priority />
            <div className="absolute inset-0 bg-gradient-to-t from-velvet to-transparent to-60%" />
            <div className="absolute inset-x-5 bottom-5 space-y-5 sm:inset-x-12 sm:bottom-8">{heading}{buttons}</div>
          </>
        )}
      </div>
      <div className="space-y-6 p-5 sm:px-12 sm:pb-10 sm:pt-4">
        <div className="space-y-3">
          {title.trailerKey && <>{heading}{buttons}</>}
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-dim">
            {recs?.match != null && <span className="font-bold text-emerald-400">{recs.match}% match</span>}
            {title.year > 0 && <span>{title.year}</span>}
            {title.duration && <span>{runtime(title.duration)}</span>}
            {title.rating && <span className="rounded border border-dim/60 px-1.5 text-sm">{title.rating}</span>}
            <span>{title.genres.join(", ")}</span>
          </p>
        </div>
        {recs?.why && <p className="text-sm text-dim">{recs.why}</p>}
        {title.kind !== "film" && (
          <p className="text-sm text-dim">{title.trailerKey ? "Only the trailer is available on Reelhouse." : "Reelhouse has no trailer for this one yet."}</p>
        )}
        <p className="max-w-[62ch] text-lg leading-relaxed">{title.synopsis}</p>
        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-[auto_1fr] [&_dt]:text-dim">
          {title.director && (<><dt>Director</dt><dd>{title.director}</dd></>)}
          {title.cast.length > 0 && (<><dt>Cast</dt><dd>{title.cast.join(", ")}</dd></>)}
          {title.license && (<><dt>Licence</dt><dd>{title.license}</dd></>)}
          {title.source && (<><dt>Source</dt><dd><a className="inline-flex items-center gap-1 underline underline-offset-4" href={title.source} target="_blank" rel="noreferrer">{title.kind === "film" ? "Internet Archive" : "TMDB"} <ExternalLink size={13} /></a></dd></>)}
        </dl>
        {title.similar.length > 0 && (
          <section className="pt-2">
            <h3 className="mb-4 text-xl font-bold">More like this</h3>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">{title.similar.map((t) => <Card key={t.id} title={t} plain />)}</div>
          </section>
        )}
      </div>
    </article>
  );
}
