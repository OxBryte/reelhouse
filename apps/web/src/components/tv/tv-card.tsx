"use client";
import Image from "next/image";
import Link from "next/link";
import type { TvItem } from "@/lib/tv";

/** One film in a TV row. Focus is shown by the screen's CSS, not hover. */
export function TvCard({ item, onFocus, autoFocus = false }: { item: TvItem; onFocus?: (i: TvItem) => void; autoFocus?: boolean }) {
  return (
    <Link
      href={`/tv/title/${item.id}`} data-tv data-tv-autofocus={autoFocus || undefined} onFocus={() => onFocus?.(item)}
      className="tv-card relative block aspect-video w-[19vw] shrink-0 overflow-hidden rounded-md bg-curtain"
      aria-label={`${item.name}, ${item.year}`}
    >
      {item.backdrop
        ? <Image src={item.backdrop} alt="" fill sizes="20vw" className="object-cover" />
        : <span className="absolute inset-0 grid place-items-center p-3 text-center text-[1.2vw] font-semibold">{item.name}</span>}
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 to-transparent px-[0.8vw] pb-[0.6vw] pt-[2vw] text-[1.05vw] font-semibold">{item.name}</span>
      {item.progress != null && (
        <span className="absolute inset-x-0 bottom-0 h-[0.3vw] bg-white/30"><span className="block h-full bg-bulb" style={{ width: `${Math.min(100, item.progress * 100)}%` }} /></span>
      )}
    </Link>
  );
}

export function TvRowView({ id, name, items, onFocus, first = false }: { id: string; name: string; items: TvItem[]; onFocus?: (i: TvItem) => void; first?: boolean }) {
  return (
    <section aria-label={name} className="py-[1vw]">
      <h2 className="mb-[0.7vw] px-[4vw] text-[1.5vw] font-semibold">{name}</h2>
      <div data-tv-group={id} className="no-scrollbar flex gap-[0.8vw] overflow-x-auto px-[4vw] py-[0.8vw]">
        {items.map((item, i) => <TvCard key={item.id} item={item} onFocus={onFocus} autoFocus={first && i === 0} />)}
      </div>
    </section>
  );
}
