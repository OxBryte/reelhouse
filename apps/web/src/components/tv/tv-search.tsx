"use client";
import { useEffect, useMemo, useState } from "react";
import { Delete } from "lucide-react";
import type { TvItem } from "@/lib/tv";
import { TvCard } from "./tv-card";
import { TvScreen } from "./tv-screen";

const KEYS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890".split("");

/** Matches every word against the name, year and genres; best name matches first. */
export function matchFilms(films: TvItem[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return films;
  const hits = films.filter((f) => {
    const hay = `${f.name} ${f.year} ${f.genres.join(" ")}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  // Names that start with the search come first, then names containing it, then genre matches.
  const q = words.join(" ");
  const rank = (f: TvItem) => { const n = f.name.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2; };
  return hits.sort((a, b) => rank(a) - rank(b));
}

/** Search with an on-screen keyboard, for remotes; a real keyboard types too. */
export function TvSearch({ films }: { films: TvItem[] }) {
  const [query, setQuery] = useState("");
  const results = useMemo(() => matchFilms(films, query), [films, query]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z0-9]$/i.test(e.key)) { setQuery((q) => q + e.key); e.preventDefault(); }
      else if (e.key === " " ) { setQuery((q) => q + " "); e.preventDefault(); }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  return (
    <TvScreen back="/tv" className="flex h-dvh gap-[3vw] overflow-hidden px-[4vw] py-[3vw]">
      <div className="w-[26vw] shrink-0">
        <p role="search" aria-label="Search for" className="mb-[1.5vw] min-h-[3.4vw] border-b-2 border-white/40 pb-[0.5vw] text-[2vw] font-semibold">
          {query || <span className="text-white/40">Search films</span>}
        </p>
        <div className="grid grid-cols-6 gap-[0.5vw]" data-tv-group="keys">
          {KEYS.map((k, i) => (
            <button key={k} data-tv data-tv-autofocus={i === 0 || undefined} className="tv-key" onClick={() => setQuery((q) => q + k.toLowerCase())}>{k}</button>
          ))}
          <button data-tv className="tv-key col-span-3" onClick={() => setQuery((q) => q + " ")}>Space</button>
          <button data-tv className="tv-key col-span-2" aria-label="Delete" onClick={() => setQuery((q) => q.slice(0, -1))}><Delete className="size-[1.5vw]" /></button>
          <button data-tv className="tv-key" onClick={() => setQuery("")}>Clear</button>
        </div>
      </div>
      <section aria-label="Results" className="no-scrollbar flex-1 overflow-y-auto">
        <h1 className="mb-[1vw] text-[1.5vw] font-semibold">{query ? `${results.length} ${results.length === 1 ? "film" : "films"}` : "All films"}</h1>
        {results.length === 0
          ? <p className="text-[1.3vw] text-white/60">Nothing matches “{query}”. Try a shorter word.</p>
          : <div className="flex flex-wrap gap-[1vw] p-[0.5vw]" data-tv-group="results">{results.map((f) => <TvCard key={f.id} item={f} />)}</div>}
      </section>
    </TvScreen>
  );
}
