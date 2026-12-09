import { Clock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Billboard } from "@/components/billboard";
import { Card } from "@/components/card";
import { RemoveProgress } from "@/components/remove-progress";
import { Row } from "@/components/row";
import { filmsFor, toTitle } from "@reelhouse/core/catalog";
import { requireProfile } from "@/lib/session";
import { getHomeRecs } from "@/lib/recommend";
import { getContinueWatching, getListTitles } from "@/lib/titles";
import { tmdbRows } from "@/lib/tmdb";
import type { Film } from "@reelhouse/core/types";

export const metadata: Metadata = { title: "Home" };

const FEATURED = ["sintel", "spring", "cosmos-laundromat", "sprite-fright", "charge", "tears-of-steel"];
const SHELVES: [string, (f: Film) => boolean][] = [
  ["Over in fifteen minutes", (f) => f.duration <= 15 * 60],
  ["Laugh out loud", (f) => f.moods.funny >= 3],
  ["Lights off", (f) => f.moods.spooky >= 2],
  ["Hard-boiled", (f) => f.genres.includes("Noir")],
  ["Silent giants", (f) => f.genres.includes("Silent")],
  ["What did I just watch?", (f) => f.moods.mindbending >= 2],
  ["Animated worlds", (f) => f.genres.includes("Animation")],
];

export default async function Browse() {
  const profile = await requireProfile();
  const films = filmsFor(profile.kids);
  const [resume, saved, recs, tmdb] = await Promise.all([
    getContinueWatching(profile.id, profile.kids), getListTitles(profile.id, profile.kids),
    getHomeRecs(profile.id, profile.kids), tmdbRows(profile.kids),
  ]);
  const options = films.filter((f) => FEATURED.includes(f.id));
  const hero = options[new Date().getDate() % options.length];
  return (
    <main>
      <Billboard film={{ id: hero.id, name: hero.name, synopsis: hero.synopsis, rating: hero.rating, backdrop: hero.backdrop, video: hero.video }} />
      <div className="relative z-10 -mt-12 space-y-10 md:-mt-[9vw] md:space-y-[3vw]">
        {resume.length > 0 && (
          <Row name={`Continue Watching for ${profile.name}`}>
            {resume.map((r) => (
              <div key={r.title.id} className="relative">
                <Card title={r.title} progress={r.position / r.duration} />
                <RemoveProgress id={r.title.id} name={r.title.name} />
              </div>
            ))}
          </Row>
        )}
        {saved.length > 0 && <Row name="My List">{saved.map((t) => <Card key={t.id} title={t} />)}</Row>}
        {recs.picks.length > 0 && (
          <Row name={recs.warm ? `Top picks for ${profile.name}` : "Popular on Reelhouse"}>
            {recs.picks.map((p) => <Card key={p.title.id} title={p.title} match={p.match} why={p.why} />)}
          </Row>
        )}
        {tmdb[0] && <Row name={profile.kids ? tmdb[0].name : "Top 10 trailers this week"} ranked={!profile.kids}>{tmdb[0].titles.slice(0, profile.kids ? 20 : 10).map((t, i) => <Card key={t.id} title={t} rank={profile.kids ? undefined : i + 1} />)}</Row>}
        <div className="gutter">
          <Link href="/showtime" className="flex flex-col gap-4 rounded bg-gradient-to-r from-bulb to-[#7a0008] p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <span>
              <span className="block text-2xl font-black sm:text-3xl">How long have you got?</span>
              <span className="mt-1 block">Pick a time and a mood. We’ll plan a film night that ends when you need it to.</span>
            </span>
            <span className="btn btn-play shrink-0"><Clock size={19} /> Plan a Showtime</span>
          </Link>
        </div>
        {recs.because.map((b) => (
          <Row key={b.seed} name={b.label}>{b.titles.map((t) => <Card key={t.id} title={t} />)}</Row>
        ))}
        {SHELVES.map(([name, test]) => {
          const titles = films.filter(test);
          return titles.length >= 2 && <Row key={name} name={name}>{titles.map((f) => <Card key={f.id} title={toTitle(f)} />)}</Row>;
        })}
        {tmdb.slice(1).map((r) => <Row key={r.name} name={r.name}>{r.titles.map((t) => <Card key={t.id} title={t} />)}</Row>)}
      </div>
    </main>
  );
}
