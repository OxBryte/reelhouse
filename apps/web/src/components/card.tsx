"use client";
import { ChevronDown, Play } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { runtime } from "@reelhouse/core/format";
import type { Title } from "@reelhouse/core/types";
import { Rank } from "./rank";
import { Still } from "./still";
import { ListButton } from "./title-buttons";

type Box = { left: number; top: number; width: number };

/** `plain` turns off the hover preview, for cards inside the pop-up. */
export function Card({ title, progress, plain = false, rank, match, why }: { title: Title; progress?: number; plain?: boolean; rank?: number; match?: number | null; why?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [box, setBox] = useState<Box | null>(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  const enter = () => {
    if (plain || !matchMedia("(hover: hover) and (min-width: 768px)").matches) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const width = Math.max(300, r.width * 1.35);
      const left = Math.min(Math.max(12, r.left + r.width / 2 - width / 2), document.documentElement.clientWidth - width - 12);
      setBox({ left: left + scrollX, top: r.top + r.height / 2 - width * 0.4 + scrollY, width });
    }, 450);
  };
  const leave = () => { clearTimeout(timer.current); setBox(null); };

  return (
    <div ref={ref} onPointerEnter={enter} onPointerLeave={() => clearTimeout(timer.current)}>
      <Link href={`/title/${title.id}`} scroll={false} className="block" onClick={leave}>
        {rank ? (
          <span className="flex items-end">
            <Rank n={rank} />
            <span className="relative z-[1] aspect-[2/3] min-w-0 flex-1 overflow-hidden rounded bg-velvet">
              <span className="absolute inset-0 grid place-items-center p-2 text-center text-sm font-bold">{title.name}</span>
              {title.poster && <Image src={title.poster} alt={title.name} fill sizes="160px" className="object-cover" />}
            </span>
            <span className="sr-only">Number {rank}</span>
          </span>
        ) : (
          <span className="relative block aspect-video overflow-hidden rounded bg-velvet">
            <Still title={title} sizes="(max-width: 640px) 45vw, 240px" />
            <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
            <span className="absolute inset-x-2.5 bottom-2.5 line-clamp-2 font-bold leading-tight">{title.name}</span>
          </span>
        )}
      </Link>
      {progress !== undefined && (
        <div className="mx-auto mt-2 h-[3px] w-4/5 bg-[#4d4d4d]"><div className="h-full bg-bulb" style={{ width: `${Math.round(progress * 100)}%` }} /></div>
      )}
      {box && <Preview title={title} box={box} onLeave={leave} match={match} why={why} />}
    </div>
  );
}

function Preview({ title, box, onLeave, match, why }: { title: Title; box: Box; onLeave: () => void; match?: number | null; why?: string }) {
  const path = usePathname();
  const start = useRef(path);
  const [rolling, setRolling] = useState(false);
  useEffect(() => { if (path !== start.current) onLeave(); }, [path, onLeave]);
  return createPortal(
    <div className="pop absolute z-20 overflow-hidden rounded-md bg-velvet shadow-[0_8px_40px_rgb(0_0_0/0.8)]" style={box} onPointerLeave={onLeave}>
      <Link href={title.kind === "film" ? `/watch/${title.id}` : `/title/${title.id}`} scroll={false} className="relative block aspect-video overflow-hidden" aria-label={`Open ${title.name}`}>
        <Still title={title} sizes="360px" />
        {title.video && (
          <video
            src={title.video} muted playsInline preload="metadata" aria-hidden tabIndex={-1}
            className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${rolling ? "opacity-100" : "opacity-0"}`}
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime = e.currentTarget.duration * 0.3;
              if (!matchMedia("(prefers-reduced-motion: reduce)").matches) void e.currentTarget.play().catch(() => {});
            }}
            onPlaying={() => setRolling(true)}
          />
        )}
      </Link>
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-2">
          {title.kind === "film" && <Link href={`/watch/${title.id}`} className="icon-btn !border-white !bg-white text-black" aria-label={`Play ${title.name}`}><Play size={20} fill="currentColor" /></Link>}
          <ListButton id={title.id} />
          <Link href={`/title/${title.id}`} scroll={false} onClick={onLeave} className="icon-btn ml-auto" aria-label={`More about ${title.name}`}><ChevronDown size={22} /></Link>
        </div>
        <p className="font-bold">{title.name}</p>
        <p className="flex flex-wrap items-center gap-2 text-sm text-dim">
          {match != null && <span className="font-bold text-emerald-400">{match}% match</span>}
          {title.rating && <span className="border border-white/40 px-1.5 leading-5">{title.rating}</span>}
          {title.year > 0 && <span>{title.year}</span>}
          {title.duration ? <span>{runtime(title.duration)}</span> : null}
          {title.kind !== "film" && <span>Trailer</span>}
        </p>
        <p className="text-sm">{title.genres.slice(0, 3).join(" • ")}</p>
        {why && <p className="text-xs text-dim">{why}</p>}
      </div>
    </div>,
    document.body,
  );
}
