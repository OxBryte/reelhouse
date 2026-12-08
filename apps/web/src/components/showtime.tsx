"use client";
import Image from "next/image";
import Link from "next/link";
import { Play, RefreshCw } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { clock, runtime } from "@reelhouse/core/format";
import { BREAK_SECONDS, buildLineup } from "@reelhouse/core/lineup";
import { MOODS, MOOD_LABEL, type LineupFilm, type Mood } from "@reelhouse/core/types";

const MIN = 10, MAX = 180, STEP = 5;

// The wall clock, to the minute. The server has no idea of the viewer's time, so it renders 0.
const subscribe = (tick: () => void) => {
  const t = setInterval(tick, 5000);
  return () => clearInterval(t);
};
const thisMinute = () => Math.floor(Date.now() / 60000) * 60000;
const useNow = () => useSyncExternalStore(subscribe, thisMinute, () => 0);

type Props = { films: LineupFilm[]; signedIn: boolean; initialMoods?: Mood[]; initialMinutes?: number };

export function Showtime({ films, signedIn, initialMoods = ["funny"], initialMinutes = 60 }: Props) {
  const [minutes, setMinutes] = useState(initialMinutes);
  const [moods, setMoods] = useState<Mood[]>(initialMoods);
  const [seed, setSeed] = useState(0);
  const now = useNow();
  const lineup = useMemo(() => buildLineup(films, moods, minutes * 60, seed), [films, moods, minutes, seed]);
  const color = "var(--color-bulb)";
  const at = (s: number) => (now ? clock(new Date(now + s * 1000)) : " ");
  const ids = lineup.slots.map((s) => s.film.id);
  const href = ids.length ? `/watch/${ids[0]}?showtime=1${ids.length > 1 ? `&next=${ids.slice(1).join(",")}` : ""}` : "";

  const toggle = (m: Mood) => {
    setSeed(0);
    setMoods((all) => (all.includes(m) ? all.filter((x) => x !== m) : [...all, m].slice(-2)));
  };

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14" style={{ "--fill": color } as React.CSSProperties}>
      <div className="space-y-9">
        <div>
          <label htmlFor="minutes" className="block font-medium">I have</label>
          <p className="mt-1 font-display text-6xl font-extrabold tracking-tight tabular-nums sm:text-7xl" >{runtime(minutes * 60)}</p>
          <input
            id="minutes" type="range" className="scrub mt-4" min={MIN} max={MAX} step={STEP} value={minutes}
            style={{ "--pct": `${((minutes - MIN) / (MAX - MIN)) * 100}%` } as React.CSSProperties}
            aria-valuetext={runtime(minutes * 60)} onChange={(e) => { setMinutes(+e.target.value); setSeed(0); }}
          />
          <p className="mt-2 text-dim">{now ? `So I need to be done by ${at(minutes * 60)}` : " "}</p>
        </div>
        <fieldset>
          <legend className="mb-3 font-medium">I want something <span className="font-normal text-dim">(pick up to two)</span></legend>
          <div className="flex flex-wrap gap-2">
            {MOODS.map((m) => {
              const on = moods.includes(m);
              return (
                <button key={m} type="button" aria-pressed={on} onClick={() => toggle(m)} className="btn !px-4"
                  style={on ? { background: "#fff", color: "#000" } : { background: "#333" }}>
                  {MOOD_LABEL[m]}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <section aria-label="Your programme" className="rounded-lg bg-velvet p-5 sm:p-7">
        {lineup.slots.length === 0 ? (
          <p className="py-16 text-center text-lg text-dim">Nothing matches that mood in {runtime(minutes * 60)}. Add a little time or try another mood.</p>
        ) : (
          <>
            <ol>
              {lineup.slots.map(({ film, start, end }, i) => (
                <li key={film.id}>
                  {i > 0 && (
                    <div className="grid grid-cols-[4.75rem_1fr] items-center gap-4 py-2 text-sm text-dim">
                      <span className="ml-auto mr-1.5 h-5 w-0.5 bg-curtain" aria-hidden /><span>{BREAK_SECONDS / 60} minute break</span>
                    </div>
                  )}
                  <div className="grid grid-cols-[4.75rem_1fr] gap-4">
                    <div className="relative text-right text-sm tabular-nums">
                      <span className="block pr-5 font-semibold">{at(start)}</span>
                      <span className="absolute bottom-0 right-0 top-0 w-1" style={{ background: color }} aria-hidden />
                    </div>
                    <div className="flex min-w-0 flex-col gap-3 sm:flex-row">
                      <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-lg bg-curtain sm:w-40">
                        {film.backdrop && <Image src={film.backdrop} alt="" fill sizes="(max-width: 640px) 70vw, 160px" className="object-cover" />}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold leading-tight">{film.name}</h3>
                        <p className="mt-1 text-sm text-dim">{film.year} · {runtime(end - start)} · {film.rating}</p>
                        <p className="mt-1 line-clamp-2 text-sm text-screen/80">{film.synopsis}</p>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-curtain pt-5">
              <p aria-live="polite">
                <span className="block font-display text-2xl font-bold tracking-tight">{now ? `Ends ${at(lineup.total)}` : " "}</span>
                <span className="text-sm text-dim">{lineup.spare >= 60 ? `${runtime(lineup.spare)} to spare` : "Right on time"} · {Math.round(lineup.match * 100)}% mood match</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <button className="btn btn-soft" onClick={() => setSeed((s) => s + 1)}><RefreshCw size={18} /> Shuffle</button>
                <Link href={signedIn ? href : "/signup"} className="btn btn-play"><Play size={18} fill="currentColor" /> {signedIn ? "Start the show" : "Sign up to watch"}</Link>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
