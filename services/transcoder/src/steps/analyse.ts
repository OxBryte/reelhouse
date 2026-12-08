import fs from "node:fs/promises";
import path from "node:path";
import { buildThumbnailVtt, parseBlackdetect, suggestMarkers, type Markers } from "@reelhouse/core/media";
import { run } from "../ffmpeg";
import { analysisArgs } from "../hls";

const COLUMNS = 10, ROWS = 10, WIDTH = 160;

/** Scrub thumbnails and skip markers, both from the smallest rendition already on disk. */
export async function analyse(o: {
  dir: string; smallest: string; duration: number; aspect: number;
  signal?: AbortSignal; onProgress: (share: number) => void;
}): Promise<{ markers: Markers }> {
  // About 200 pictures whatever the length: every 2 s for shorts, up to every 30 s for features.
  const interval = Math.min(30, Math.max(2, Math.round(o.duration / 200)));
  const height = Math.max(2, Math.round(WIDTH / o.aspect / 2) * 2);
  await fs.mkdir(path.join(o.dir, "thumbs"), { recursive: true });
  const { stderr } = await run("ffmpeg", analysisArgs({
    input: path.join(o.dir, o.smallest, "index.m3u8"), sheetPattern: path.join(o.dir, "thumbs", "sheet-%03d.jpg"),
    interval, width: WIDTH, height, columns: COLUMNS, rows: ROWS,
  }), { signal: o.signal, onProgress: (s) => o.onProgress(s / o.duration) });
  const count = Math.ceil(o.duration / interval);
  const vtt = buildThumbnailVtt({ interval, columns: COLUMNS, rows: ROWS, width: WIDTH, height, count, sheet: (i) => `sheet-${String(i).padStart(3, "0")}.jpg` }, o.duration);
  await fs.writeFile(path.join(o.dir, "thumbs", "thumbs.vtt"), vtt);
  return { markers: suggestMarkers(parseBlackdetect(stderr), o.duration) };
}
