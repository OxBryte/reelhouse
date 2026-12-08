import fs from "node:fs/promises";
import path from "node:path";
import { languageLabel, srtToVtt, subtitleLanguage } from "@reelhouse/core/media";

export type FoundTrack = { lang: string; label: string; auto: boolean; file: string };

type ArchiveFile = { name: string; size?: string };
const MAX_BYTES = 2_000_000;

/** Archive item id from a details link such as https://archive.org/details/Sintel */
export const archiveId = (source: string) => /archive\.org\/details\/([^/?#]+)/.exec(source)?.[1] ?? null;

/**
 * Copies any subtitle files the Internet Archive holds for the item, as WebVTT.
 * One track per language: a person-made file wins over a machine transcript.
 */
export async function fetchArchiveSubtitles(source: string, outDir: string, signal?: AbortSignal): Promise<FoundTrack[]> {
  const id = archiveId(source);
  if (!id) return [];
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { signal });
  if (!res.ok) throw new Error(`Archive metadata answered ${res.status}`);
  const files = ((await res.json()) as { files?: ArchiveFile[] }).files ?? [];
  const picked = new Map<string, { file: ArchiveFile; auto: boolean }>();
  for (const file of files) {
    const found = subtitleLanguage(file.name);
    if (!found || Number(file.size ?? 0) > MAX_BYTES) continue;
    const key = `${found.lang}${found.auto ? "-auto" : ""}`;
    if (!picked.has(key)) picked.set(key, { file, auto: found.auto });
  }
  const tracks: FoundTrack[] = [];
  await fs.mkdir(path.join(outDir, "subs"), { recursive: true });
  for (const [key, { file, auto }] of picked) {
    const r = await fetch(`https://archive.org/download/${encodeURIComponent(id)}/${file.name.split("/").map(encodeURIComponent).join("/")}`, { signal });
    if (!r.ok) continue;
    const text = await r.text();
    const vtt = text.trimStart().startsWith("WEBVTT") ? text : srtToVtt(text);
    if (!/-->/.test(vtt)) continue;
    const name = `subs/${key}.vtt`;
    await fs.writeFile(path.join(outDir, name), vtt);
    const lang = key.replace("-auto", "");
    tracks.push({ lang, auto, label: `${languageLabel(lang)}${auto ? " (auto)" : ""}`, file: name });
  }
  return tracks;
}
