import fs from "node:fs/promises";
import path from "node:path";
import { getFilm } from "@reelhouse/core/catalog";
import { estimateBytes, pickLadder } from "@reelhouse/core/media";
import type { Db } from "@reelhouse/db";
import { mediaAssets, subtitleTracks, titleMarkers } from "@reelhouse/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { env } from "./env";
import { inputFlags, probe, run } from "./ffmpeg";
import { hlsArgs } from "./hls";
import { log } from "./log";
import type { Job } from "./queue";
import { analyse } from "./steps/analyse";
import { fetchArchiveSubtitles } from "./steps/subtitles";
import type { Storage } from "./storage";

/** How much of the bar each step fills. Encoding is nearly all the work. */
const WEIGHT = { probe: 0.02, encode: 0.83, analyse: 0.1, subtitles: 0.03, publish: 0.02 };

export type Report = (step: string, progress: number) => Promise<void>;

export async function processJob(job: Job, deps: { db: Db; storage: Storage; report: Report; signal: AbortSignal }) {
  const { db, storage, report, signal } = deps;
  const film = getFilm(job.titleId);
  if (!film) throw new Error(`No film called "${job.titleId}" in the catalog`);
  await db.update(mediaAssets).set({ status: "processing", updatedAt: new Date() }).where(eq(mediaAssets.titleId, film.id));

  const dir = await storage.workDir(job.id);
  try {
    await report("probe", 0);
    const source = await probe(film.video, signal);
    const renditions = pickLadder(source);
    const needed = estimateBytes(renditions, source.duration);
    const free = await storage.freeBytes();
    if (free - needed < env.reserveBytes) {
      throw new Error(`Not enough disk: needs about ${gb(needed)}, ${gb(free)} free, ${gb(env.reserveBytes)} kept spare`);
    }
    log.info("encoding", { job: job.id, title: film.id, source: `${source.width}x${source.height}`, renditions: renditions.map((r) => r.name), estimate: gb(needed) });

    let base = WEIGHT.probe;
    await report("encode", base);
    await run("ffmpeg", hlsArgs({ input: film.video, inputFlags: inputFlags(film.video), outDir: dir, renditions, hasAudio: source.hasAudio, encoder: env.encoder }), {
      signal, onProgress: (s) => void report("encode", base + WEIGHT.encode * Math.min(1, s / source.duration)),
    });
    base += WEIGHT.encode;

    await report("analyse", base);
    const { markers } = await analyse({
      dir, smallest: renditions.at(-1)!.name, duration: source.duration, aspect: source.width / source.height, signal,
      onProgress: (share) => void report("analyse", base + WEIGHT.analyse * Math.min(1, share)),
    });
    base += WEIGHT.analyse;

    await report("subtitles", base);
    const tracks = await fetchArchiveSubtitles(film.source, dir, signal).catch((e: Error) => {
      log.warn("subtitles skipped", { job: job.id, error: e.message });
      return [];
    });
    base += WEIGHT.subtitles;

    await report("publish", base);
    const bytes = await storage.sizeOf(dir);
    const [{ revision }] = await db.execute<{ revision: number }>(sql`
      select coalesce(max(revision), 0) + 1 as revision from media_assets where title_id = ${film.id}`).then((r) => r.rows);
    await storage.publish(dir, film.id, revision);

    await db.transaction(async (tx) => {
      await tx.insert(mediaAssets).values({
        titleId: film.id, status: "ready", duration: source.duration, thumbnails: true, bytes, revision, detected: markers,
        renditions: renditions.map(({ name, width, height, videoKbps, audioKbps }) => ({ name, width, height, videoKbps, audioKbps })),
      }).onConflictDoUpdate({
        target: mediaAssets.titleId,
        set: { status: "ready", duration: source.duration, thumbnails: true, bytes, revision, detected: markers, updatedAt: new Date(),
          renditions: sql`excluded.renditions` },
      });
      // Archive subtitles are replaced; uploads from the admin studio are kept.
      await tx.delete(subtitleTracks).where(and(eq(subtitleTracks.titleId, film.id), eq(subtitleTracks.source, "archive")));
      if (tracks.length) await tx.insert(subtitleTracks).values(tracks.map((t) => ({ ...t, titleId: film.id, source: "archive" as const }))).onConflictDoNothing();
      await tx.insert(titleMarkers).values({ titleId: film.id, ...markers, source: "auto" })
        .onConflictDoUpdate({ target: titleMarkers.titleId, set: { ...markers, updatedAt: new Date() }, setWhere: eq(titleMarkers.source, "auto") });
    });
    await storage.prune(film.id, revision);
    log.info("ready", { job: job.id, title: film.id, revision, size: gb(bytes), subtitles: tracks.map((t) => t.lang), markers });
  } catch (e) {
    await storage.discard(dir);
    throw e;
  }
}

const gb = (b: number) => `${(b / 1024 ** 3).toFixed(2)} GB`;

/** Removes scratch folders left by a crash. */
export async function cleanScratch(root: string) {
  await fs.rm(path.join(root, ".work"), { recursive: true, force: true });
}
