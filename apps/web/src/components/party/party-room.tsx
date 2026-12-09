"use client";
import { ArrowLeft, Captions, Maximize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX, WifiOff } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { timecode } from "@reelhouse/core/format";
import { correction, expectedPosition } from "@reelhouse/core/party";
import { useScreenSlot } from "../use-screen-slot";
import { useStream } from "../use-stream";
import { PartySide } from "./party-side";
import { useParty } from "./use-party";

type Film = { id: string; name: string; duration: number; video: string; backdrop: string | null };
type Sub = { id: string; lang: string; label: string; src: string };
type Props = { code: string; me: string; myName: string; hostId: string | null; film: Film; hls: string | null; subtitles: Sub[] };

const SYNC_EVERY_MS = 400;

/** Shows one subtitle track (by index) and hides the rest; -1 hides them all. */
function showTrack(v: HTMLVideoElement, index: number) {
  const tracks = v.textTracks;
  for (let i = 0; i < tracks.length; i++) tracks[i].mode = i === index ? "showing" : "hidden";
}

export function PartyRoom({ code, me, myName, hostId, film, hls, subtitles }: Props) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const party = useParty(code, myName);
  const { state, members, ended } = party;
  const [now, setNow] = useState(0);
  const [muted, setMuted] = useState(false);
  const [needsTap, setNeedsTap] = useState(false);
  const [sub, setSub] = useState<number>(-1);
  const [scrub, setScrub] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  useStream(video, hls, film.video, () => setFailed(true));
  const slot = useScreenSlot(film.id, Boolean(state?.playing) && !ended);

  const mine = members.find((m) => m.profileId === me);
  const canControl = Boolean(state?.anyoneControls || mine?.remote);
  const remote = members.find((m) => m.remote);

  // Follow the party: every few hundred ms, line the player up with where the film should be.
  useEffect(() => {
    if (!state) return;
    const tick = () => {
      const v = video.current;
      if (!v || v.readyState < 1) return;
      if (ended || slot.blocked) { if (!v.paused) v.pause(); return; }
      const c = correction(v.currentTime, expectedPosition(state, party.serverNow(), film.duration), state.playing);
      if (c.seek != null) v.currentTime = c.seek;
      if (v.playbackRate !== c.rate) v.playbackRate = c.rate;
      if (state.playing && v.paused && !v.ended) {
        // Browsers block sound until someone has clicked; ask once instead of failing quietly.
        v.play().then(() => setNeedsTap(false)).catch(() => setNeedsTap(true));
      } else if (!state.playing && !v.paused) v.pause();
    };
    tick();
    const t = setInterval(tick, SYNC_EVERY_MS);
    return () => clearInterval(t);
    // party.serverNow reads a ref, so it doesn't need to restart the loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, ended, slot.blocked, film.duration]);

  useEffect(() => { if (video.current) showTrack(video.current, sub); }, [sub, subtitles.length]);

  const here = () => video.current?.currentTime ?? 0;
  const toggle = () => {
    if (!state || !canControl) return;
    void party.send({ type: state.playing ? "pause" : "play", position: here() });
  };
  const seekTo = (t: number) => {
    if (!canControl) return;
    const p = Math.max(0, Math.min(film.duration, t));
    if (video.current) video.current.currentTime = p;
    void party.send({ type: "seek", position: p });
  };
  const leave = () => {
    navigator.sendBeacon(`/api/party/${code}`, new Blob([JSON.stringify({ type: "leave" })], { type: "application/json" }));
    router.push("/browse");
  };

  const fullscreen = async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await box.current?.requestFullscreen().catch(() => {});
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, button")) return;
      if (e.key === " " || e.key === "k") { e.preventDefault(); toggle(); }
      else if (e.key === "ArrowLeft") seekTo(here() - 10);
      else if (e.key === "ArrowRight") seekTo(here() + 10);
      else if (e.key === "m") setMuted((m) => !m);
      else if (e.key === "f") void fullscreen();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  const shown = scrub ?? now;
  const status = !state ? "Connecting…" : canControl ? null : remote ? `${remote.name} has the remote` : "Waiting for the host";

  return (
    <div className="flex min-h-dvh flex-col bg-black lg:h-dvh lg:flex-row">
      <div ref={box} className="group relative flex min-h-[56vw] flex-1 items-center justify-center bg-black lg:min-h-0">
        <video
          ref={video} className="max-h-full w-full" playsInline muted={muted} poster={film.backdrop ?? undefined}
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)} onClick={toggle}
        >
          {subtitles.map((s) => <track key={s.id} kind="subtitles" src={s.src} srcLang={s.lang} label={s.label} />)}
        </video>

        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          {party.bursts.map((b) => (
            <span key={b.id} className="party-burst absolute bottom-24 text-center" style={{ left: `${b.x}%` }}>
              <span className="block text-5xl">{b.emoji}</span>
              <span className="block text-xs font-semibold drop-shadow">{b.name}</span>
            </span>
          ))}
        </div>

        <div className="absolute inset-x-0 top-0 flex items-center gap-4 bg-gradient-to-b from-black/80 to-transparent p-4">
          <button onClick={leave} className="icon-btn" aria-label="Leave the party"><ArrowLeft size={22} /></button>
          <div className="min-w-0">
            <p className="truncate font-bold">{film.name}</p>
            <p className="text-sm text-dim">Watch party · {members.filter((m) => m.here).length} watching</p>
          </div>
          {!party.connected && state && <span className="ml-auto flex items-center gap-2 rounded bg-black/70 px-3 py-1 text-sm"><WifiOff size={16} /> Reconnecting…</span>}
        </div>

        {party.notice && <p role="status" className="absolute left-1/2 top-20 -translate-x-1/2 rounded-full bg-black/80 px-4 py-2 text-sm ring-1 ring-screen/20">{party.notice}</p>}

        <div className="absolute inset-x-0 bottom-0 space-y-2 bg-gradient-to-t from-black/90 to-transparent p-4 pt-10">
          <input
            type="range" min={0} max={film.duration} step={1} value={Math.round(shown)} disabled={!canControl}
            aria-label="Position" aria-valuetext={`${timecode(shown)} of ${timecode(film.duration)}`}
            onChange={(e) => setScrub(Number(e.target.value))}
            onPointerUp={() => { if (scrub != null) { seekTo(scrub); setScrub(null); } }}
            onKeyUp={() => { if (scrub != null) { seekTo(scrub); setScrub(null); } }}
            className="party-range w-full accent-bulb disabled:opacity-60"
          />
          <div className="flex items-center gap-2">
            <button className="icon-btn" disabled={!canControl || !state} onClick={toggle} aria-label={state?.playing ? "Pause for everyone" : "Play for everyone"}>
              {state?.playing ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" />}
            </button>
            <button className="icon-btn" disabled={!canControl} onClick={() => seekTo(here() - 10)} aria-label="Back 10 seconds"><RotateCcw size={20} /></button>
            <button className="icon-btn" disabled={!canControl} onClick={() => seekTo(here() + 10)} aria-label="Forward 10 seconds"><RotateCw size={20} /></button>
            <button className="icon-btn" onClick={() => setMuted(!muted)} aria-label={muted ? "Unmute" : "Mute"}>{muted ? <VolumeX size={20} /> : <Volume2 size={20} />}</button>
            <span className="text-sm tabular-nums text-dim">{timecode(shown)} / {timecode(film.duration)}</span>
            {status && <span className="ml-2 hidden text-sm text-dim sm:inline">{status}</span>}
            <span className="ml-auto" />
            {subtitles.length > 0 && (
              <button className="icon-btn" aria-pressed={sub >= 0} onClick={() => setSub((s) => (s + 2 > subtitles.length ? -1 : s + 1))}
                aria-label={sub >= 0 ? `Subtitles: ${subtitles[sub].label}` : "Subtitles off"} title={sub >= 0 ? subtitles[sub].label : "Subtitles off"}>
                <Captions size={20} />
              </button>
            )}
            <button className="icon-btn" onClick={fullscreen} aria-label="Full screen"><Maximize size={20} /></button>
          </div>
        </div>

        {needsTap && !ended && !slot.blocked && (
          <button className="absolute inset-0 grid place-content-center gap-3 bg-black/70 text-center" onClick={() => { void video.current?.play().then(() => setNeedsTap(false)).catch(() => {}); }}>
            <span className="mx-auto grid size-20 place-items-center rounded-full bg-screen text-black"><Play size={36} fill="currentColor" /></span>
            <span className="text-xl font-bold">The film’s already playing. Tap to join in.</span>
          </button>
        )}
        {slot.blocked && (
          <div role="alertdialog" aria-labelledby="party-screens" className="absolute inset-0 grid place-content-center gap-4 bg-black/90 p-6 text-center">
            <h2 id="party-screens" className="text-2xl font-bold">All your screens are busy</h2>
            <p className="text-dim">{slot.blocked.plan} allows {slot.blocked.screens} at once. Stop watching elsewhere, then try again.</p>
            <div className="flex justify-center gap-3"><button className="btn btn-play" onClick={slot.retry}>Try again</button><Link className="btn btn-soft" href="/plans">Get more screens</Link></div>
          </div>
        )}
        {failed && <p role="alert" className="absolute bottom-28 left-1/2 -translate-x-1/2 rounded bg-black/80 px-4 py-2">This film won’t play right now.</p>}
        {ended && (
          <div className="absolute inset-0 grid place-content-center gap-4 bg-black/90 p-6 text-center">
            <h2 className="text-3xl font-bold">The party’s over</h2>
            <p className="text-dim">The host ended it. Thanks for watching together.</p>
            <div className="flex justify-center gap-3"><Link className="btn btn-play" href={`/watch/${film.id}`}>Keep watching on my own</Link><Link className="btn btn-soft" href="/browse">Back to Reelhouse</Link></div>
          </div>
        )}
      </div>

      <PartySide code={code} me={me} hostId={hostId} party={party} position={here} anyoneControls={Boolean(state?.anyoneControls)} />
    </div>
  );
}
