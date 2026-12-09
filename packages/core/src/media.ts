/**
 * Pure helpers for the video pipeline. The worker uses them to plan and describe
 * its output, and the player uses the VTT parsers. Nothing here touches disk or network.
 */

// ---------------------------------------------------------------- quality ladder

/** One rung of the bitrate ladder, sized for a 16:9 box of `height` lines. */
export type Rung = { name: string; height: number; videoKbps: number; audioKbps: number };

export const LADDER: readonly Rung[] = [
  { name: "720p", height: 720, videoKbps: 3000, audioKbps: 128 },
  { name: "540p", height: 540, videoKbps: 1600, audioKbps: 128 },
  { name: "360p", height: 360, videoKbps: 700, audioKbps: 96 },
  { name: "240p", height: 240, videoKbps: 350, audioKbps: 64 },
];

/** A rendition the worker will actually encode. */
export type Rendition = {
  name: string;
  width: number;
  height: number;
  videoKbps: number;
  maxKbps: number;
  bufferKbits: number;
  audioKbps: number;
};

const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

/**
 * Chooses up to `max` renditions for a source, best first.
 *
 * - Never upscales: a rung is used only if the source has (nearly) that many lines.
 * - Each picture fits a 16:9 box of the rung's height, so a 2.39:1 film gets the full
 *   width and fewer lines, and its bitrate drops in step with its pixel count.
 */
export function pickLadder(source: { width: number; height: number }, max = 3): Rendition[] {
  if (!(source.width > 0 && source.height > 0)) throw new Error("Source has no picture size");
  const aspect = source.width / source.height;
  const fits = LADDER.filter((r) => r.height <= source.height * 1.1);
  const rungs = (fits.length ? fits : [LADDER[LADDER.length - 1]]).slice(0, max);
  return rungs.map((r) => {
    const boxW = (r.height * 16) / 9;
    const [w, h] = aspect >= 16 / 9 ? [boxW, boxW / aspect] : [r.height * aspect, r.height];
    const width = even(Math.min(w, source.width));
    const height = even(Math.min(h, source.height));
    const share = Math.max(0.6, (width * height) / (boxW * r.height));
    const videoKbps = Math.round((r.videoKbps * share) / 10) * 10;
    return {
      name: r.name, width, height, videoKbps,
      maxKbps: Math.round(videoKbps * 1.5), bufferKbits: videoKbps * 2, audioKbps: r.audioKbps,
    };
  });
}

/** Rough output size, so the worker can refuse a job that won't fit on disk. */
export function estimateBytes(renditions: Rendition[], seconds: number): number {
  const kbps = renditions.reduce((s, r) => s + r.videoKbps + r.audioKbps, 0);
  return Math.round(((kbps * 1000) / 8) * seconds * 1.08);
}

// ---------------------------------------------------------------- ffmpeg output

/** Reads `-progress pipe:1` output and returns the newest position in seconds, if any. */
export function parseProgress(chunk: string): { seconds: number | null; done: boolean } {
  let seconds: number | null = null;
  let done = false;
  for (const line of chunk.split(/\r?\n/)) {
    const [key, value] = line.split("=");
    if ((key === "out_time_us" || key === "out_time_ms") && /^\d+$/.test(value ?? "")) seconds = Number(value) / 1e6;
    if (key === "progress" && value?.trim() === "end") done = true;
  }
  return { seconds, done };
}

export type Gap = { start: number; end: number };

/** Pulls the black stretches out of ffmpeg's `blackdetect` log lines. */
export function parseBlackdetect(log: string): Gap[] {
  const gaps: Gap[] = [];
  const re = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)/g;
  for (let m; (m = re.exec(log)); ) gaps.push({ start: Number(m[1]), end: Number(m[2]) });
  return gaps.sort((a, b) => a.start - b.start);
}

// ---------------------------------------------------------------- skip intro / credits

export type Markers = { introStart: number | null; introEnd: number | null; creditsStart: number | null };

/**
 * Guesses where the opening titles end and the end credits begin, from fades to black.
 * A guess, flagged as automatic: the admin studio can correct it.
 *
 * - Intro: films of 6+ minutes only. The last fade to black inside the opening
 *   stretch (12% of the film, at most 4 minutes) that ends 20+ seconds in.
 * - Credits: the first fade to black inside the closing stretch
 *   (12% of the film, widened to 4 minutes, but never more than a quarter of it).
 */
export function suggestMarkers(gaps: Gap[], duration: number): Markers {
  const solid = gaps.filter((g) => g.end - g.start >= 0.3 && g.end <= duration + 1);
  let introEnd: number | null = null;
  if (duration >= 360) {
    const limit = Math.min(240, duration * 0.12);
    const opening = solid.filter((g) => g.end >= 20 && g.end <= limit);
    if (opening.length) introEnd = round1(opening[opening.length - 1].end);
  }
  const window = Math.min(duration * 0.25, Math.max(duration * 0.12, 240));
  const closing = solid.find((g) => g.start >= duration - window && g.start <= duration - 10);
  return {
    introStart: introEnd === null ? null : 0,
    introEnd,
    creditsStart: closing ? round1(closing.start) : null,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------------------------------------------------------------- WebVTT

export function vttTime(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${pad(h)}:${pad(m)}:${pad(s)}.${String(ms % 1000).padStart(3, "0")}`;
}
const pad = (n: number) => String(n).padStart(2, "0");

export function parseVttTime(text: string): number {
  const parts = text.trim().replace(",", ".").split(":").map(Number);
  if (parts.some((p) => Number.isNaN(p))) return NaN;
  return parts.reduce((total, p) => total * 60 + p, 0);
}

/** SubRip to WebVTT: header, dot decimals, and no stray carriage returns or BOM. */
export function srtToVtt(srt: string): string {
  const body = srt
    .replace(/^﻿/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/(\d{1,2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2")
    .trim();
  return `WEBVTT\n\n${body}\n`;
}

export type SpriteSpec = {
  /** Seconds between pictures. */
  interval: number;
  columns: number;
  rows: number;
  width: number;
  height: number;
  /** How many pictures there are in total. */
  count: number;
  /** File name of sheet `index`, counting from 1. */
  sheet: (index: number) => string;
};

/** The VTT file that maps each stretch of time to one picture on a sprite sheet. */
export function buildThumbnailVtt(spec: SpriteSpec, duration: number): string {
  const perSheet = spec.columns * spec.rows;
  const cues: string[] = [];
  for (let i = 0; i < spec.count; i++) {
    const start = i * spec.interval;
    if (start >= duration) break;
    const end = Math.min(duration, start + spec.interval);
    const cell = i % perSheet;
    const x = (cell % spec.columns) * spec.width;
    const y = Math.floor(cell / spec.columns) * spec.height;
    cues.push(`${vttTime(start)} --> ${vttTime(end)}\n${spec.sheet(Math.floor(i / perSheet) + 1)}#xywh=${x},${y},${spec.width},${spec.height}`);
  }
  return `WEBVTT\n\n${cues.join("\n\n")}\n`;
}

export type ThumbCue = { start: number; end: number; url: string; x: number; y: number; w: number; h: number };

/** Reads a thumbnail VTT back, resolving each sheet against `base`. */
export function parseThumbnailVtt(text: string, base: string): ThumbCue[] {
  const cues: ThumbCue[] = [];
  const re = /([\d:.]+)\s+-->\s+([\d:.]+)[^\n]*\n([^\s#]+)#xywh=(\d+),(\d+),(\d+),(\d+)/g;
  for (let m; (m = re.exec(text.replace(/\r\n?/g, "\n"))); ) {
    cues.push({
      start: parseVttTime(m[1]), end: parseVttTime(m[2]), url: new URL(m[3], base).toString(),
      x: +m[4], y: +m[5], w: +m[6], h: +m[7],
    });
  }
  return cues;
}

/** Binary search: the picture to show for a moment in the film. */
export function cueAt<T extends { start: number; end: number }>(cues: T[], t: number): T | null {
  let lo = 0, hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (t < cues[mid].start) hi = mid - 1;
    else if (t >= cues[mid].end) lo = mid + 1;
    else return cues[mid];
  }
  return cues.length && t >= cues[cues.length - 1].end ? cues[cues.length - 1] : null;
}

// ---------------------------------------------------------------- languages

export const LANGUAGES: Record<string, string> = {
  en: "English", es: "Español", fr: "Français", it: "Italiano", de: "Deutsch", pt: "Português",
  nl: "Nederlands", ru: "Русский", ja: "日本語", zh: "中文", ko: "한국어", pl: "Polski", cs: "Čeština",
};
export const languageLabel = (code: string) => LANGUAGES[code] ?? code.toUpperCase();

/**
 * Guesses the language of a subtitle file from its name, as the Internet Archive names
 * them ("film.en.srt", "film.asr.srt" for machine transcripts).
 */
export function subtitleLanguage(fileName: string): { lang: string; auto: boolean } | null {
  const parts = fileName.toLowerCase().split(".");
  if (!/^(srt|vtt)$/.test(parts.at(-1) ?? "")) return null;
  if (parts.includes("asr")) return { lang: "en", auto: true };
  const code = parts.length > 2 ? parts.at(-2)! : "en";
  return /^[a-z]{2}$/.test(code) ? { lang: code, auto: false } : { lang: "en", auto: false };
}

/**
 * Drops variants taller than the cap from an HLS master playlist. Each variant is a
 * #EXT-X-STREAM-INF line followed by its URI, which starts with the rung folder ("720p/").
 */
export function capPlaylist(text: string, cap: number) {
  const lines = text.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith("#EXT-X-STREAM-INF") && i + 1 < lines.length) {
      const h = Number(/^(\d+)p\//.exec(lines[i + 1])?.[1]);
      if (Number.isFinite(h) && h > cap) { i++; continue; }
    }
    out.push(lines[i]);
  }
  return out.join("\n");
}
