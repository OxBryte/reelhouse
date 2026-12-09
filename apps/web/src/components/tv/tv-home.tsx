"use client";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Search, Monitor } from "lucide-react";
import { runtime } from "@reelhouse/core/format";
import type { TvItem, TvRow } from "@/lib/tv";
import { TvRowView } from "./tv-card";
import { TvScreen } from "./tv-screen";

/** The TV home page: a big picture of whatever is focused, with rows underneath. */
export function TvHome({ rows, profile }: { rows: TvRow[]; profile: { name: string } }) {
  const [active, setActive] = useState<TvItem | null>(rows[0]?.items[0] ?? null);
  return (
    <TvScreen className="flex h-dvh flex-col overflow-hidden">
      <header className="relative h-[52vh] shrink-0">
        {active?.backdrop && <Image key={active.id} src={active.backdrop} alt="" fill sizes="100vw" priority className="tv-fade object-cover" />}
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/70 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0b] via-transparent to-transparent" />
        <nav aria-label="TV" className="relative flex items-center gap-[1vw] px-[4vw] pt-[2.5vw] text-[1.1vw]">
          <span className="mr-[2vw] font-mark text-[2.4vw] tracking-wide text-bulb">REELHOUSE</span>
          <Link href="/tv/search" data-tv className="tv-pill"><Search className="size-[1.3vw]" /> Search</Link>
          <Link href="/tv/profiles" data-tv className="tv-pill">{profile.name}</Link>
          <Link href="/browse" data-tv className="tv-pill"><Monitor className="size-[1.3vw]" /> Leave TV mode</Link>
        </nav>
        {active && (
          <div className="relative mt-[3vw] max-w-[46vw] px-[4vw]" aria-live="polite">
            <h1 className="line-clamp-1 font-mark text-[4vw] leading-tight tracking-wide">{active.name}</h1>
            <p className="mt-[0.8vw] flex gap-[1vw] text-[1.15vw] text-white/80">
              {active.match != null && <span className="font-semibold text-green-400">{active.match}% match</span>}
              <span>{active.year}</span><span className="rounded border border-white/40 px-[0.4vw]">{active.rating}</span><span>{runtime(active.duration)}</span>
            </p>
            <p className="mt-[0.8vw] line-clamp-2 text-[1.2vw] text-white/90">{active.synopsis}</p>
            {active.why && <p className="mt-[0.6vw] text-[1vw] text-white/60">{active.why}</p>}
          </div>
        )}
      </header>
      <main className="no-scrollbar relative z-10 -mt-[3vw] flex-1 overflow-y-auto pb-[6vw]">
        {rows.map((r, i) => <TvRowView key={r.id} {...r} onFocus={setActive} first={i === 0} />)}
      </main>
    </TvScreen>
  );
}
