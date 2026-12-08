import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/card";
import { filmsFor, toTitle } from "@reelhouse/core/catalog";
import { requireProfile } from "@/lib/session";

export const metadata: Metadata = { title: "Films" };

export default async function Films({ searchParams }: { searchParams: Promise<{ genre?: string }> }) {
  const profile = await requireProfile();
  const { genre } = await searchParams;
  const all = filmsFor(profile.kids);
  const genres = [...new Set(all.flatMap((f) => f.genres))].sort();
  const active = genres.find((g) => g === genre);
  const films = active ? all.filter((f) => f.genres.includes(active)) : all;
  return (
    <main className="gutter space-y-8 pt-28">
      <h1 className="text-3xl font-medium sm:text-4xl">{active ?? "All films"}</h1>
      <nav aria-label="Genres" className="flex flex-wrap gap-2">
        {[undefined, ...genres].map((g) => (
          <Link key={g ?? "all"} href={g ? `/films?genre=${encodeURIComponent(g)}` : "/films"} aria-current={g === active ? "page" : undefined}
            className={`btn !px-4 ${g === active ? "btn-play" : "btn-soft"}`}>{g ?? "All"}</Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-10 md:grid-cols-4 xl:grid-cols-6">{films.map((f) => <Card key={f.id} title={toTitle(f)} />)}</div>
    </main>
  );
}
