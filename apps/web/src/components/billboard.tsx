"use client";
import { Info, Play, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Film } from "@reelhouse/core/types";
import { Still } from "./still";

export function Billboard({ film }: { film: Pick<Film, "id" | "name" | "synopsis" | "rating" | "backdrop" | "video"> }) {
  const video = useRef<HTMLVideoElement>(null);
  const [rolling, setRolling] = useState(false);
  const [muted, setMuted] = useState(true);
  useEffect(() => {
    const v = video.current;
    if (!v || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => { v.src = film.video; void v.play().catch(() => {}); }, 1500);
    // Stop the clip once it's off screen.
    const seen = new IntersectionObserver(([e]) => {
      if (!v.src) return;
      if (e.isIntersecting) void v.play().catch(() => {}); else v.pause();
    }, { threshold: 0.2 });
    seen.observe(v);
    return () => { clearTimeout(t); seen.disconnect(); v.pause(); };
  }, [film.video]);
  return (
    <section className="relative flex h-[78svh] min-h-[480px] items-end overflow-hidden md:h-[56.25vw] md:max-h-[92svh]">
      <Still title={film} sizes="100vw" priority />
      <video
        ref={video} muted={muted} playsInline preload="none" aria-hidden tabIndex={-1}
        className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 ${rolling ? "opacity-100" : "opacity-0"}`}
        onLoadedMetadata={(e) => { e.currentTarget.currentTime = e.currentTarget.duration * 0.2; }}
        onPlaying={() => setRolling(true)} onEnded={() => setRolling(false)}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-black/75 to-transparent to-60%" />
      <div className="absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-house to-transparent" />
      <div className="gutter relative max-w-3xl space-y-4 pb-20 md:pb-[13vw]">
        <h1 className="text-5xl font-black drop-shadow-lg sm:text-7xl lg:text-8xl">{film.name}</h1>
        <p className="max-w-[46ch] text-base drop-shadow-md sm:text-xl">{film.synopsis}</p>
        <div className="flex flex-wrap gap-3 pt-1">
          <Link className="btn btn-play !px-7 sm:text-lg" href={`/watch/${film.id}`}><Play size={24} fill="currentColor" /> Play</Link>
          <Link className="btn btn-soft !px-7 sm:text-lg" href={`/title/${film.id}`} scroll={false}><Info size={24} /> More Info</Link>
        </div>
      </div>
      <div className="absolute bottom-[14vw] right-0 hidden items-center gap-4 md:flex">
        {rolling && <button className="icon-btn" onClick={() => setMuted(!muted)} aria-label={muted ? "Turn sound on" : "Turn sound off"}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>}
        <span className="border-l-[3px] border-[#dcdcdc] bg-[#333]/60 py-1.5 pl-3 pr-12">{film.rating}</span>
      </div>
    </section>
  );
}
