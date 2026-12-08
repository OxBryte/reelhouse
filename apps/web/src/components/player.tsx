"use client";
import { ArrowLeft, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, SkipForward, Volume2, VolumeX } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock, runtime, timecode } from "@reelhouse/core/format";
import { BREAK_SECONDS } from "@reelhouse/core/lineup";

type Item = { id: string; name: string; duration: number; backdrop: string | null };
type Props = { film: Item & { video: string }; resumeAt: number; showtime: boolean; queue: Item[] };
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

export function Player({ film, resumeAt, showtime, queue }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const resumed = useRef(false);
  const lastSaved = useRef(-1);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(resumeAt);
  const [length, setLength] = useState(film.duration);
  const [buffered, setBuffered] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState(false);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [full, setFull] = useState(false);
  const [awake, setAwake] = useState(true);
  const [ended, setEnded] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [endsAt, setEndsAt] = useState("");
  const next = queue[0];

  const save = useCallback((beacon = false) => {
    const v = video.current;
    if (!v || !resumed.current || Math.abs(v.currentTime - lastSaved.current) < 1) return;
    lastSaved.current = v.currentTime;
    const body = JSON.stringify({ id: film.id, position: v.ended ? film.duration : v.currentTime });
    if (beacon) navigator.sendBeacon("/api/progress", new Blob([body], { type: "application/json" }));
    else void fetch("/api/progress", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
  }, [film.id, film.duration]);

  const toggle = useCallback(() => {
    const v = video.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {}); else v.pause();
  }, []);
  const seek = useCallback((to: number) => {
    const v = video.current;
    if (!v || !Number.isFinite(v.duration)) return;
    v.currentTime = Math.min(Math.max(0, to), v.duration - 0.2);
    setTime(v.currentTime);
  }, []);
  const toggleMute = useCallback(() => { const v = video.current; if (v) v.muted = !v.muted; }, []);
  const changeVolume = useCallback((to: number) => {
    const v = video.current;
    if (v) { v.volume = Math.min(1, Math.max(0, to)); v.muted = false; }
  }, []);
  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (box.current?.requestFullscreen) return void box.current.requestFullscreen().catch(() => {});
    // iPhones only allow the video itself to go full screen.
    (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
  }, []);
  const leave = useCallback(() => {
    save();
    router.push(showtime ? "/showtime" : "/browse");
    router.refresh();
  }, [router, save, showtime]);
  const playNext = useCallback(() => {
    if (!next) return;
    const rest = queue.slice(1).map((q) => q.id).join(",");
    router.replace(`/watch/${next.id}${showtime ? `?showtime=1${rest ? `&next=${rest}` : ""}` : ""}`);
  }, [next, queue, router, showtime]);

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setAwake(false), 3000);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const v = video.current;
      const el = e.target as HTMLElement;
      wake();
      if (!v || ["SELECT", "INPUT"].includes(el.tagName)) return;
      if (el.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
      const keys: Record<string, () => void> = {
        " ": toggle, k: toggle, ArrowLeft: () => seek(v.currentTime - 10), ArrowRight: () => seek(v.currentTime + 10),
        ArrowUp: () => changeVolume(v.volume + 0.1), ArrowDown: () => changeVolume(v.volume - 0.1), m: toggleMute, f: toggleFull,
        Escape: () => { if (!document.fullscreenElement) leave(); },
      };
      const run = keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (run) { e.preventDefault(); run(); }
    };
    const onFull = () => setFull(Boolean(document.fullscreenElement));
    const onHide = () => { if (document.visibilityState === "hidden") save(true); };
    addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFull);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFull);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [changeVolume, leave, save, seek, toggle, toggleFull, toggleMute, wake]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => save(), 10000);
    return () => clearInterval(t);
  }, [playing, save]);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    if (!ended || !next) return;
    const deadline = Date.now() + (showtime ? BREAK_SECONDS : 10) * 1000;
    const t = setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      setCountdown(Math.max(0, left));
      if (left <= 0) { clearInterval(t); playNext(); }
    }, 250);
    return () => clearInterval(t);
  }, [ended, next, playNext, showtime]);

  // When the whole show (this film, breaks and what follows) will finish.
  const updateEnd = () => {
    const v = video.current;
    const left = (length - (v?.currentTime ?? 0)) / (v?.playbackRate || 1);
    const later = showtime ? queue.reduce((s, q) => s + q.duration + BREAK_SECONDS, 0) : 0;
    setEndsAt(clock(new Date(Date.now() + (left + later) * 1000)));
  };
  const controls = awake || !playing;

  return (
    <div ref={box} className={`fixed inset-0 bg-black ${controls ? "" : "cursor-none"}`} onPointerMove={wake} onFocusCapture={wake}>
      <h1 className="sr-only">{film.name}</h1>
      <video
        ref={video} src={film.video} className="size-full" autoPlay playsInline preload="auto" onClick={(e) => { if (matchMedia("(hover: hover)").matches) toggle(); else { e.preventDefault(); wake(); } }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setLength(v.duration);
          if (resumeAt) v.currentTime = resumeAt;
          resumed.current = true;
          updateEnd();
        }}
        onPlay={() => { setPlaying(true); setEnded(false); updateEnd(); wake(); }} onPause={() => { setPlaying(false); save(); }}
        onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)} onWaiting={() => setWaiting(true)}
        onTimeUpdate={(e) => { setTime(e.currentTarget.currentTime); updateEnd(); }}
        onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setBuffered(b.end(b.length - 1)); }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
        onEnded={() => { setEnded(true); setCountdown(showtime ? BREAK_SECONDS : 10); save(); if (!next) leave(); }}
        onError={() => setFailed(true)}
      />

      {waiting && !failed && !ended && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status">
          <div className="size-14 animate-spin rounded-full border-4 border-screen/25 border-t-bulb" /><span className="sr-only">Loading film</span>
        </div>
      )}

      {!playing && !waiting && !failed && !ended && (
        <button onClick={toggle} aria-label={`Play ${film.name}`} className="absolute left-1/2 top-1/2 z-10 grid size-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black/50 text-white hover:bg-black/70">
          <Play size={44} fill="currentColor" />
        </button>
      )}

      {failed && (
        <div className="absolute inset-0 grid place-content-center gap-5 bg-house p-6 text-center">
          <h2 className="text-3xl font-bold">This film won’t load right now</h2>
          <p className="text-dim">The Internet Archive, which hosts it, isn’t answering. Try again in a minute.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button className="btn btn-play" onClick={() => { setFailed(false); setWaiting(true); video.current?.load(); }}>Try again</button>
            <button className="btn btn-soft" onClick={leave}>Go back</button>
          </div>
        </div>
      )}

      {ended && next && !failed && (
        <div className="absolute inset-0 grid place-items-center bg-house p-6">
          <div className="w-full max-w-lg space-y-5">
            <p className="text-lg text-dim">{showtime ? "Stretch your legs. Next film in" : "Up next in"} <span className="font-semibold tabular-nums text-screen">{timecode(countdown)}</span></p>
            {next.backdrop && <div className="relative aspect-video overflow-hidden rounded-2xl"><Image src={next.backdrop} alt="" fill sizes="512px" className="object-cover" /></div>}
            <h2 className="text-4xl font-extrabold">{next.name}</h2>
            <p className="text-dim">{runtime(next.duration)}</p>
            <div className="flex gap-3"><button className="btn btn-play" onClick={playNext}><Play size={20} fill="currentColor" /> Play now</button><button className="btn btn-soft" onClick={leave}>Stop here</button></div>
          </div>
        </div>
      )}

      {!failed && !ended && (
        <div className={`absolute inset-0 flex flex-col justify-between transition-opacity duration-300 ${controls ? "opacity-100" : "pointer-events-none opacity-0"} [&>*]:pointer-events-auto pointer-events-none`}>
          <div className="gutter flex items-center gap-4 bg-gradient-to-b from-black/80 to-transparent pb-12 pt-4">
            <button className="player-btn" onClick={leave} aria-label="Back"><ArrowLeft size={30} /></button>
            <p className="min-w-0 flex-1 truncate font-display text-lg font-bold">{film.name}</p>
            {endsAt && <p className="shrink-0 tabular-nums">{showtime ? "Show ends" : "Ends"} {endsAt}</p>}
          </div>
          <div className="gutter bg-gradient-to-t from-black/90 to-transparent pb-5 pt-16">
            <div className="flex items-center gap-4">
              <div className="relative flex flex-1 items-center">
                <div className="pointer-events-none absolute h-1.5 rounded-full bg-screen/25" style={{ width: `${(buffered / length) * 100}%` }} />
                <input type="range" className="scrub relative" aria-label="Seek" aria-valuetext={`${timecode(time)} of ${timecode(length)}`} min={0} max={Math.floor(length)} step={1} value={Math.floor(time)}
                  style={{ "--pct": `${(time / length) * 100}%` } as React.CSSProperties} onChange={(e) => seek(+e.target.value)} />
              </div>
              <span className="shrink-0 text-sm tabular-nums">{timecode(time)} / {timecode(length)}</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <button className="player-btn" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>{playing ? <Pause size={32} fill="currentColor" /> : <Play size={32} fill="currentColor" />}</button>
              <button className="player-btn" onClick={() => seek(time - 10)} aria-label="Back 10 seconds"><RotateCcw size={26} /></button>
              <button className="player-btn" onClick={() => seek(time + 10)} aria-label="Forward 10 seconds"><RotateCw size={26} /></button>
              <button className="player-btn" onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>{muted || volume === 0 ? <VolumeX size={20} /> : <Volume2 size={26} />}</button>
              <input type="range" className="scrub hidden !w-24 sm:block" aria-label="Volume" min={0} max={1} step={0.05} value={muted ? 0 : volume} style={{ "--pct": `${(muted ? 0 : volume) * 100}%` } as React.CSSProperties} onChange={(e) => changeVolume(+e.target.value)} />
              <div className="ml-auto flex items-center gap-2">
                {showtime && next && <button className="player-btn" onClick={playNext} aria-label={`Skip to ${next.name}`} title={`Skip to ${next.name}`}><SkipForward size={20} /></button>}
                <select className="hidden min-h-11 bg-transparent px-3 sm:block [&>option]:text-black" aria-label="Playback speed" value={speed} onChange={(e) => { if (video.current) video.current.playbackRate = +e.target.value; }}>
                  {SPEEDS.map((s) => <option key={s} value={s}>{s}×</option>)}
                </select>
                <button className="player-btn hidden sm:inline-grid" onClick={() => { void video.current?.requestPictureInPicture?.().catch(() => {}); }} aria-label="Picture in picture"><PictureInPicture2 size={20} /></button>
                <button className="player-btn" onClick={toggleFull} aria-label={full ? "Exit full screen" : "Full screen"}>{full ? <Minimize size={20} /> : <Maximize size={26} />}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
