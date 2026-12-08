"use client";
import { Crosshair, Play, RotateCcw } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { resetMarkers, saveMarkers, type StudioResult } from "@/lib/studio-actions";
import { clockText, parseClock } from "@/lib/studio-format";
import { useStream } from "../use-stream";

type Markers = { introStart: number | null; introEnd: number | null; creditsStart: number | null };
type Field = keyof Markers;
const FIELDS: { key: Field; label: string; hint: string }[] = [
  { key: "introStart", label: "Intro starts", hint: "Where Skip Intro first appears" },
  { key: "introEnd", label: "Intro ends", hint: "Where Skip Intro jumps to" },
  { key: "creditsStart", label: "Credits start", hint: "When Up next appears" },
];

/**
 * Watch the film and set Skip Intro and credits times from where the picture is.
 * Saved markers are marked as edited, so later conversions leave them alone.
 */
export function MarkerEditor({ titleId, hls, mp4, duration, markers, detected, edited }: {
  titleId: string; hls: string | null; mp4: string; duration: number; markers: Markers; detected: Markers | null; edited: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useStream(videoRef, hls, mp4, () => {});
  const [values, setValues] = useState<Record<Field, string>>({
    introStart: clockText(markers.introStart), introEnd: clockText(markers.introEnd), creditsStart: clockText(markers.creditsStart),
  });
  const [result, save, saving] = useActionState<StudioResult, FormData>(saveMarkers.bind(null, titleId), {});
  const [resetting, startReset] = useTransition();
  const [resetResult, setResetResult] = useState<StudioResult | null>(null);
  const [length, setLength] = useState(duration);

  const take = (key: Field) => {
    const t = videoRef.current?.currentTime;
    if (t != null) setValues((v) => ({ ...v, [key]: clockText(Math.round(t * 10) / 10) }));
  };
  const jump = (key: Field) => {
    const t = parseClock(values[key]);
    const v = videoRef.current;
    if (v && t != null && !Number.isNaN(t)) { v.currentTime = Math.max(0, t - (key === "introEnd" ? 2 : 0)); void v.play().catch(() => {}); }
  };
  const at = (key: Field) => { const t = parseClock(values[key]); return t == null || Number.isNaN(t) ? null : t; };
  const intro = [at("introStart"), at("introEnd")] as const;
  const credits = at("creditsStart");
  const pct = (t: number) => `${Math.min(100, (t / length) * 100)}%`;
  const message = resetResult ?? result;

  return (
    <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
      <div>
        <video ref={videoRef} controls playsInline preload="metadata" className="aspect-video w-full rounded-md bg-black"
          onLoadedMetadata={(e) => setLength(e.currentTarget.duration || duration)} />
        <div className="relative mt-3 h-3 overflow-hidden rounded-full bg-screen/10" aria-hidden>
          {intro[0] != null && intro[1] != null && intro[1] > intro[0] && <div className="absolute inset-y-0 bg-sky-400/80" style={{ left: pct(intro[0]), width: `calc(${pct(intro[1])} - ${pct(intro[0])})` }} />}
          {credits != null && <div className="absolute inset-y-0 right-0 bg-amber-400/80" style={{ left: pct(credits) }} />}
        </div>
        <p className="mt-2 flex gap-4 text-xs text-dim">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-sky-400" /> Intro</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-amber-400" /> Credits</span>
        </p>
      </div>

      <form action={save} className="space-y-4" onSubmit={() => setResetResult(null)}>
        {FIELDS.map(({ key, label, hint }) => (
          <div key={key}>
            <label htmlFor={`m-${key}`} className="font-medium">{label}</label>
            <p className="text-sm text-dim">{hint}</p>
            <div className="mt-1.5 flex gap-2">
              <input id={`m-${key}`} name={key} value={values[key]} onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
                inputMode="decimal" placeholder="none" autoComplete="off" className="field !min-h-11 flex-1 tabular-nums" />
              <button type="button" className="btn btn-soft !min-h-11 !px-3" onClick={() => take(key)} title="Use the player's current time"><Crosshair size={18} /><span className="sr-only">Use current time for {label.toLowerCase()}</span></button>
              <button type="button" className="btn btn-soft !min-h-11 !px-3" onClick={() => jump(key)} disabled={at(key) == null} title="Play from here"><Play size={18} /><span className="sr-only">Play from {label.toLowerCase()}</span></button>
            </div>
          </div>
        ))}
        <p className="text-sm text-dim">
          {detected && (detected.introEnd != null || detected.creditsStart != null)
            ? <>Detected automatically: intro {detected.introEnd != null ? `${clockText(detected.introStart)}–${clockText(detected.introEnd)}` : "none"}, credits {detected.creditsStart != null ? `from ${clockText(detected.creditsStart)}` : "none"}.</>
            : "The worker found no clear intro or credits in this film."}
          {edited && " You’ve edited these, so new conversions won’t change them."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn btn-main" disabled={saving}>{saving ? "Saving…" : "Save markers"}</button>
          {edited && (
            <button type="button" className="btn btn-soft" disabled={resetting} onClick={() => startReset(async () => {
              const r = await resetMarkers(titleId);
              setResetResult(r);
              if (r.ok) setValues({ introStart: clockText(detected?.introStart), introEnd: clockText(detected?.introEnd), creditsStart: clockText(detected?.creditsStart) });
            })}><RotateCcw size={16} /> Use detected</button>
          )}
        </div>
        <p role="status" className={`text-sm ${message.error ? "text-alarm" : "text-dim"}`}>{message.error ?? message.ok}</p>
      </form>
    </div>
  );
}
