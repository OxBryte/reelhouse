import type { Metadata } from "next";
import { Card } from "@/components/card";
import { SearchBox } from "@/components/search-box";
import { filmsFor, searchFilms, toTitle } from "@reelhouse/core/catalog";
import { requireProfile } from "@/lib/session";
import { tmdbSearch } from "@/lib/tmdb";

export const metadata: Metadata = { title: "Search" };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const profile = await requireProfile();
  const raw = (await searchParams).q;
  const q = (typeof raw === "string" ? raw : "").trim().slice(0, 100);
  const films = q ? searchFilms(q, profile.kids) : filmsFor(profile.kids).slice(0, 10);
  const trailers = q ? await tmdbSearch(q, profile.kids) : [];
  const titles = [...films.map(toTitle), ...trailers];
  return (
    <main className="gutter space-y-8 pt-28">
      <h1 className="sr-only">Search</h1>
      <SearchBox initial={q} />
      <p role="status" className="text-dim">{!q ? "Try one of these" : titles.length ? `${titles.length} ${titles.length === 1 ? "result" : "results"} for “${q}”` : `Nothing found for “${q}”. Try a title, actor, director or genre.`}</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-10 md:grid-cols-4 xl:grid-cols-6">{titles.map((t) => <Card key={t.id} title={t} />)}</div>
    </main>
  );
}
