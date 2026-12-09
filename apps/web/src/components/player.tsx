"use client";
import { ArrowLeft, Captions, Check, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, RotateCw, Settings, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { clock, runtime, timecode } from "@reelhouse/core/format";
import { BREAK_SECONDS } from "@reelhouse/core/lineup";
import type { Stream } from "@/lib/media";
import { useStream, type StreamStats } from "./use-stream";
import { useScreenSlot } from "./use-screen-slot";
import { useThumbnails } from "./use-thumbnails";

type Item = { id: string; name: string; duration: number; backdrop: string | null };
type Props = { film: Item & { video: string }; stream: Stream | null; resumeAt: number; showtime: boolean; queue: Item[]; /** Where Back goes; the home page unless set. */ exitTo?: string };
type Menu = null | "settings" | "subs";
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const SUBS_KEY = "rh_subs";
const CREDITS_COUNTDOWN = 10;
const NO_TRACKS: Stream["subtitles"] = [];

export function Player({ film, stream, resumeAt, showtime, queue, exitTo }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const resumed = useRef(false);
  const lastTime = useRef(resumeAt);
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
  const [menu, setMenu] = useState<Menu>(null);
  const [subs, setSubs] = useState("off");
  const [hover, setHover] = useState<{ t: number; x: number; width: number } | null>(null);
  const [showStats, setShowStats] = useState(false);
  const [stats, setStats] = useState<StreamStats | null>(null);
  const [creditsLeft, setCreditsLeft] = useState(CREDITS_COUNTDOWN);
  const [creditsDismissed, setCreditsDismissed] = useState(false);
  const next = queue[0];
  const markers = stream?.markers ?? null;
  const tracks = stream?.subtitles ?? NO_TRACKS;

  const media = useStream(video, stream?.hls ?? null, film.video, () => setFailed(true));
  const thumbAt = useThumbnails(stream?.thumbnails ?? null);
  const slot = useScreenSlot(film.id, playing);
  // Every screen on the plan is busy: stop here until one frees up.
  useEffect(() => { if (slot.blocked) video.current?.pause(); }, [slot.blocked]);
  const readStats = useRef(media.stats);
  useEffect(() => { readStats.current = media.stats; });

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
    router.push(exitTo ?? (showtime ? "/showtime" : "/browse"));
    router.refresh();
  }, [router, save, showtime, exitTo]);
  const playNext = useCallback(() => {
    if (!next) return;
    save();
    const rest = queue.slice(1).map((q) => q.id).join(",");
    router.replace(`/watch/${next.id}${showtime ? `?showtime=1${rest ? `&next=${rest}` : ""}` : ""}`);
  }, [next, queue, router, save, showtime]);
  const chooseSubs = useCallback((id: string) => {
    setSubs(id);
    try { localStorage.setItem(SUBS_KEY, id === "off" ? "off" : id.replace("-auto", "")); } catch {}
  }, []);

  const inIntro = markers?.introStart != null && markers.introEnd != null && time >= markers.introStart && time < markers.introEnd - 1;
  const skipIntro = useCallback(() => { if (markers?.introEnd != null) seek(markers.introEnd); }, [markers, seek]);
  const inCredits = markers?.creditsStart != null && time >= markers.creditsStart && !ended;
  const controls = awake || !playing || menu !== null;
  const creditsCard = inCredits && Boolean(next) && !creditsDismissed;

  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setAwake(false), 3000);
  }, []);

  // The viewer's subtitle language carries over from film to film.
  useEffect(() => {
    let saved = "off";
    try { saved = localStorage.getItem(SUBS_KEY) ?? "off"; } catch {}
    const match = tracks.find((t) => t.id === saved) ?? tracks.find((t) => t.lang === saved);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading a browser-only preference once
    if (match) setSubs(match.id);
  }, [tracks]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const apply = () => {
      for (const t of Array.from(v.textTracks)) {
        if (t.kind === "subtitles" || t.kind === "captions") t.mode = t.id === subs ? "showing" : "disabled";
      }
    };
    apply();
    v.textTracks.addEventListener("addtrack", apply);
    return () => v.textTracks.removeEventListener("addtrack", apply);
  }, [subs]);

  // Keep subtitle lines clear of the control bar while it shows.
  useEffect(() => {
    const v = video.current;
    const track = v && Array.from(v.textTracks).find((t) => t.mode === "showing");
    if (!track) return;
    const place = () => {
      for (const cue of Array.from(track.cues ?? [])) {
        if (!(cue instanceof VTTCue)) continue;
        cue.snapToLines = false;
        cue.line = controls ? 76 : 90;
      }
    };
    place();
    track.addEventListener("cuechange", place);
    return () => track.removeEventListener("cuechange", place);
  }, [controls, subs]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const v = video.current;
      const el = e.target as HTMLElement;
      wake();
      if (!v || ["SELECT", "INPUT"].includes(el.tagName) && e.key !== "Escape") return;
      if (el.tagName === "BUTTON" && (e.key === " " || e.key === "Enter")) return;
      const cycleSubs = () => {
        const ids = ["off", ...tracks.map((t) => t.id)];
        chooseSubs(ids[(ids.indexOf(subs) + 1) % ids.length]);
      };
      const keys: Record<string, () => void> = {
        " ": toggle, k: toggle, ArrowLeft: () => seek(v.currentTime - 10), ArrowRight: () => seek(v.currentTime + 10),
        ArrowUp: () => changeVolume(v.volume + 0.1), ArrowDown: () => changeVolume(v.volume - 0.1), m: toggleMute, f: toggleFull,
        c: cycleSubs, i: () => setShowStats((s) => !s), s: () => { if (inIntro) skipIntro(); },
        Escape: () => { if (menu) setMenu(null); else if (!document.fullscreenElement) leave(); },
      };
      // TV remotes send their own names and codes for Back.
      const back = ["GoBack", "BrowserBack"].includes(e.key) || e.keyCode === 461 || e.keyCode === 10009;
      const run = back ? keys.Escape : keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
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
  }, [changeVolume, chooseSubs, inIntro, leave, menu, save, seek, skipIntro, subs, toggle, toggleFull, toggleMute, tracks, wake]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => save(), 10000);
    return () => clearInterval(t);
  }, [playing, save]);
  useEffect(() => () => clearTimeout(hideTimer.current), []);

  useEffect(() => {
    if (!showStats) return;
    const read = () => setStats(readStats.current());
    read();
    const t = setInterval(read, 1000);
    return () => clearInterval(t);
  }, [showStats]);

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

  // Outside a Showtime, the credits roll into the next film unless the viewer stays.
  // In a Showtime the break comes first, so the film plays out as planned.
  useEffect(() => {
    if (!creditsCard || showtime || !playing) return;
    const deadline = Date.now() + CREDITS_COUNTDOWN * 1000;
    const t = setInterval(() => {
      const left = Math.ceil((deadline - Date.now()) / 1000);
      setCreditsLeft(Math.max(0, left));
      if (left <= 0) { clearInterval(t); playNext(); }
    }, 250);
    return () => { clearInterval(t); setCreditsLeft(CREDITS_COUNTDOWN); };
  }, [creditsCard, playNext, playing, showtime]);

  // When the whole show (this film, breaks and what follows) will finish.
  const updateEnd = () => {
    const v = video.current;
    const left = (length - (v?.currentTime ?? 0)) / (v?.playbackRate || 1);
    const later = showtime ? queue.reduce((s, q) => s + q.duration + BREAK_SECONDS, 0) : 0;
    setEndsAt(clock(new Date(Date.now() + (left + later) * 1000)));
  };
  const hoverAt = (clientX: number) => {
    const r = bar.current?.getBoundingClientRect();
    if (!r || !length) return;
    const x = Math.min(Math.max(0, clientX - r.left), r.width);
    setHover({ t: (x / r.width) * length, x, width: r.width });
  };
  const thumb = hover ? thumbAt(hover.t) : null;
  const quality = media.levels.length
    ? media.chosen === -1 ? `Auto${media.playingLabel ? ` (${media.playingLabel})` : ""}` : media.levels.find((l) => l.index === media.chosen)?.label
    : null;

  return (
    <div ref={box} className={`fixed inset-0 bg-black ${controls ? "" : "cursor-none"}`} onPointerMove={wake} onFocusCapture={wake}>
      <h1 className="sr-only">{film.name}</h1>
      <video
        ref={video} className="size-full" autoPlay playsInline preload="auto"
        onClick={(e) => { if (menu) return setMenu(null); if (matchMedia("(hover: hover)").matches) toggle(); else { e.preventDefault(); wake(); } }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setLength(v.duration);
          // After a source switch, carry on from where the viewer was.
          const at = resumed.current ? lastTime.current : resumeAt;
          if (at) v.currentTime = at;
          resumed.current = true;
          updateEnd();
        }}
        onPlay={() => { setPlaying(true); setEnded(false); updateEnd(); wake(); }} onPause={() => { setPlaying(false); save(); }}
        onPlaying={() => setWaiting(false)} onCanPlay={() => setWaiting(false)} onWaiting={() => setWaiting(true)}
        onTimeUpdate={(e) => { const t = e.currentTarget.currentTime; setTime(t); if (resumed.current) lastTime.current = t; updateEnd(); }}
        onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setBuffered(b.end(b.length - 1)); }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        onRateChange={(e) => setSpeed(e.currentTarget.playbackRate)}
        onEnded={() => { setEnded(true); setCountdown(showtime ? BREAK_SECONDS : 10); save(); if (!next) leave(); }}
        // hls.js reports its own errors and recovers from most of them.
        onError={() => { if (media.engine !== "hls.js") setFailed(true); }}
      >
        {tracks.map((t) => <track key={t.id} id={t.id} kind="subtitles" src={t.src} srcLang={t.lang} label={t.label} />)}
      </video>

      {waiting && !failed && !ended && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" role="status">
          <div className="size-14 animate-spin rounded-full border-4 border-screen/25 border-t-bulb" /><span className="sr-only">Loading film</span>
        </div>
      )}

      {!playing && !waiting && !failed && !ended && !menu && (
        <button onClick={toggle} aria-label={`Play ${film.name}`} className="absolute left-1/2 top-1/2 z-10 grid size-24 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-white bg-black/50 text-white hover:bg-black/70">
          <Play size={44} fill="currentColor" />
        </button>
      )}

      {inIntro && !failed && (
        <button onClick={skipIntro} className={`absolute right-5 z-20 min-h-12 rounded border-2 border-screen/70 bg-black/60 px-6 font-semibold transition-[bottom] hover:bg-screen hover:text-black sm:right-10 ${controls ? "bottom-36" : "bottom-12"}`}>
          Skip Intro
        </button>
      )}

      {creditsCard && next && !failed && (
        <aside aria-label="Up next" className={`pop absolute right-5 z-20 w-72 overflow-hidden rounded-md bg-velvet/95 shadow-2xl sm:right-10 ${controls ? "bottom-36" : "bottom-12"}`}>
          {next.backdrop && <div className="relative aspect-video"><Image src={next.backdrop} alt="" fill sizes="288px" className="object-cover" /></div>}
          <div className="space-y-3 p-4">
            <p className="text-sm text-dim">{showtime ? "Up next, after a short break" : <>Next film in <span className="tabular-nums text-screen">{creditsLeft}</span></>}</p>
            <p className="font-bold">{next.name}</p>
            <div className="flex gap-2">
              {showtime
                ? <button className="btn btn-play !min-h-10 flex-1 !px-3 text-sm" onClick={() => seek(length)}>Skip credits</button>
                : <button className="btn btn-play !min-h-10 flex-1 !px-3 text-sm" onClick={playNext}><Play size={16} fill="currentColor" /> Play now</button>}
              <button className="btn btn-soft !min-h-10 !px-3 text-sm" onClick={() => setCreditsDismissed(true)}>Watch credits</button>
            </div>
          </div>
        </aside>
      )}

      {showStats && stats && (
        <div className="absolute left-4 top-20 z-30 rounded bg-black/80 p-3 font-mono text-xs leading-relaxed text-screen">
          <div className="mb-1 flex items-center justify-between gap-6"><b>Playback</b><button aria-label="Close stats" onClick={() => setShowStats(false)}><X size={14} /></button></div>
          <p>Engine: {stats.engine === "mp4" ? "original file" : stats.engine === "native" ? "HLS (Safari)" : "HLS (hls.js)"}</p>
          <p>Picture: {stats.width}×{stats.height}{stats.levelKbps ? ` at ${stats.levelKbps} kbps` : ""}</p>
          {stats.bandwidthKbps != null && <p>Connection: ~{(stats.bandwidthKbps / 1000).toFixed(1)} Mbps</p>}
          <p>Buffered ahead: {stats.bufferAhead.toFixed(1)} s</p>
          <p>Dropped frames: {stats.dropped} of {stats.frames}</p>
        </div>
      )}

      {slot.blocked && (
        <div role="alertdialog" aria-labelledby="screens-title" className="absolute inset-0 z-40 grid place-content-center gap-5 bg-house/95 p-6 text-center">
          <h2 id="screens-title" className="text-3xl font-bold">Too many people are watching</h2>
          <p className="mx-auto max-w-md text-dim">
            {slot.blocked.plan} lets {slot.blocked.screens === 1 ? "one screen" : `${slot.blocked.screens} screens`} watch at once. Right now:
          </p>
          <ul className="mx-auto space-y-1">{slot.blocked.watching.map((w, i) => <li key={i}><span className="font-semibold">{w.profile}</span> <span className="text-dim">is watching</span> {w.title}</li>)}</ul>
          <div className="flex flex-wrap justify-center gap-3">
            <button className="btn btn-play" onClick={() => { slot.retry(); void video.current?.play().catch(() => {}); }}>Try again</button>
            <a className="btn btn-soft" href="/plans">Get more screens</a>
            <button className="btn btn-soft" onClick={leave}>Go back</button>
          </div>
        </div>
      )}

      {failed && (
        <div className="absolute inset-0 grid place-content-center gap-5 bg-house p-6 text-center">
          <h2 className="text-3xl font-bold">This film won’t load right now</h2>
          <p className="text-dim">{media.engine === "mp4" ? "The Internet Archive, which hosts it, isn’t answering." : "The stream stopped answering."} Try again in a minute.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button className="btn btn-play" onClick={() => { setFailed(false); setWaiting(true); media.retry(); }}>Try again</button>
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
              <div ref={bar} className="relative flex flex-1 items-center" onPointerMove={(e) => hoverAt(e.clientX)} onPointerLeave={() => setHover(null)}>
                {hover && (
                  <div className="pointer-events-none absolute bottom-6 flex -translate-x-1/2 flex-col items-center gap-1" style={{ left: Math.min(Math.max(hover.x, thumb ? thumb.w * 0.75 : 30), hover.width - (thumb ? thumb.w * 0.75 : 30)) }}>
                    {thumb && (
                      <div className="overflow-hidden rounded border-2 border-screen bg-black" style={{ width: thumb.w * 1.5, height: thumb.h * 1.5 }}>
                        <div style={{ width: thumb.w, height: thumb.h, background: `url(${thumb.url}) -${thumb.x}px -${thumb.y}px`, transform: "scale(1.5)", transformOrigin: "top left" }} />
                      </div>
                    )}
                    <span className="rounded bg-black/70 px-1.5 text-sm font-semibold tabular-nums">{timecode(hover.t)}</span>
                  </div>
                )}
                <div className="pointer-events-none absolute h-1.5 rounded-full bg-screen/25" style={{ width: `${(buffered / length) * 100}%` }} />
                {markers?.introStart != null && markers.introEnd != null && (
                  <div aria-hidden className="pointer-events-none absolute h-1.5 bg-screen/20" style={{ left: `${(markers.introStart / length) * 100}%`, width: `${((markers.introEnd - markers.introStart) / length) * 100}%` }} />
                )}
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
              <div className="relative ml-auto flex items-center gap-2">
                {showtime && next && <button className="player-btn" onClick={playNext} aria-label={`Skip to ${next.name}`} title={`Skip to ${next.name}`}><SkipForward size={20} /></button>}
                {tracks.length > 0 && (
                  <button className={`player-btn ${subs !== "off" ? "text-screen" : ""}`} onClick={() => setMenu(menu === "subs" ? null : "subs")} aria-label="Subtitles" aria-expanded={menu === "subs"} title="Subtitles (c)">
                    <Captions size={26} />
                  </button>
                )}
                <button className="player-btn" onClick={() => setMenu(menu === "settings" ? null : "settings")} aria-label="Playback settings" aria-expanded={menu === "settings"}><Settings size={24} /></button>
                <button className="player-btn hidden sm:inline-grid" onClick={() => { void video.current?.requestPictureInPicture?.().catch(() => {}); }} aria-label="Picture in picture"><PictureInPicture2 size={20} /></button>
                <button className="player-btn" onClick={toggleFull} aria-label={full ? "Exit full screen" : "Full screen"}>{full ? <Minimize size={20} /> : <Maximize size={26} />}</button>

                {menu === "subs" && (
                  <MenuPanel title="Subtitles">
                    <Choice on={subs === "off"} onClick={() => chooseSubs("off")}>Off</Choice>
                    {tracks.map((t) => <Choice key={t.id} on={subs === t.id} onClick={() => chooseSubs(t.id)}>{t.label}</Choice>)}
                  </MenuPanel>
                )}
                {menu === "settings" && (
                  <MenuPanel title="Settings">
                    <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wider text-dim">Quality{quality ? ` · ${quality}` : ""}</p>
                    {media.levels.length ? (
                      <>
                        <Choice on={media.chosen === -1} onClick={() => media.choose(-1)}>Auto <span className="text-dim">matches your connection</span></Choice>
                        {media.levels.map((l) => <Choice key={l.index} on={media.chosen === l.index} onClick={() => media.choose(l.index)}>{l.label} <span className="text-dim">{(l.kbps / 1000).toFixed(1)} Mbps</span></Choice>)}
                      </>
                    ) : (
                      <p className="px-3 py-2 text-sm text-dim">{media.engine === "native" ? "Chosen automatically by your browser" : "Original file, one quality"}</p>
                    )}
                    <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-wider text-dim">Speed</p>
                    <div className="flex flex-wrap gap-1 px-2 pb-1">
                      {SPEEDS.map((s) => (
                        <button key={s} aria-pressed={speed === s} onClick={() => { if (video.current) video.current.playbackRate = s; }}
                          className={`min-h-9 rounded px-2.5 text-sm ${speed === s ? "bg-screen text-black" : "hover:bg-screen/10"}`}>{s}×</button>
                      ))}
                    </div>
                  </MenuPanel>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuPanel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div role="menu" aria-label={title} className="pop absolute bottom-full right-0 mb-3 max-h-[60vh] w-72 overflow-y-auto rounded-md bg-velvet/95 py-2 shadow-2xl ring-1 ring-screen/10">
      <p className="px-3 pb-1 text-base font-bold">{title}</p>
      {children}
    </div>
  );
}

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button role="menuitemradio" aria-checked={on} onClick={onClick} className="flex min-h-10 w-full items-center gap-3 px-3 text-left text-sm hover:bg-screen/10">
      <Check size={16} className={on ? "opacity-100" : "opacity-0"} />
      <span className="flex flex-1 items-baseline justify-between gap-2">{children}</span>
    </button>
  );
}
