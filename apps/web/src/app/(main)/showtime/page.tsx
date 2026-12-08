import type { Metadata } from "next";
import { Showtime } from "@/components/showtime";
import { filmsFor, toLineupFilm } from "@reelhouse/core/catalog";
import { requireProfile } from "@/lib/session";

export const metadata: Metadata = { title: "Showtime" };

export default async function ShowtimePage() {
  const profile = await requireProfile();
  return (
    <main className="gutter mx-auto max-w-[1400px] space-y-12 pt-28">
      <div className="space-y-3">
        <h1 className="text-4xl font-extrabold sm:text-5xl">Showtime</h1>
        <p className="max-w-[55ch] text-lg text-dim">Less scrolling, more watching. Choose a time and a mood, and get a film night that ends when it should.</p>
      </div>
      <Showtime films={filmsFor(profile.kids).map(toLineupFilm)} signedIn />
    </main>
  );
}
