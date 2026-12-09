import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Player } from "@/components/player";
import { filmsFor, getFilm, similarFilms } from "@reelhouse/core/catalog";
import { requireProfile } from "@/lib/session";
import { requireMember } from "@/lib/access";
import { getTitleState } from "@/lib/titles";
import { getStream } from "@/lib/media";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ showtime?: string; next?: string | string[]; from?: string; t?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: getFilm((await params).id)?.name ?? "Watch" };
}

export default async function Watch({ params, searchParams }: Props) {
  const [{ access }, profile] = await Promise.all([requireMember(), requireProfile()]);
  if (!access.ok) return null;
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const allowed = filmsFor(profile.kids);
  const film = allowed.find((f) => f.id === id);
  if (!film) notFound();
  const [state, stream] = await Promise.all([getTitleState(profile.id, id), getStream(id, access.plan.maxHeight)]);
  const inShow = query.showtime === "1";
  const queue = inShow && typeof query.next === "string"
    ? query.next.split(",").slice(0, 5).flatMap((q) => allowed.find((f) => f.id === q && f.id !== id) ?? [])
    : [];
  const slim = (f: typeof film) => ({ id: f.id, name: f.name, duration: f.duration, backdrop: f.backdrop });
  return (
    <Player
      key={id} film={{ ...slim(film), video: film.video }} stream={stream}
      // A Showtime promises an end time, so its films always run from the start.
      resumeAt={inShow || query.t === "0" ? 0 : state.position}
      showtime={inShow} exitTo={query.from === "tv" ? `/tv/title/${film.id}` : undefined} queue={(inShow ? queue : similarFilms(film, profile.kids, 1)).map(slim)}
    />
  );
}
