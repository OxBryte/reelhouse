import "server-only";
import fs from "node:fs/promises";
import { desc, eq, sql } from "drizzle-orm";
import { FILMS, getFilm } from "@reelhouse/core/catalog";
import type { Film } from "@reelhouse/core/types";
import { mediaAssets, studioAudit, subtitleTracks, titleMarkers, transcodeJobs, transcodeWorkers, type JobStatus, type MediaStatus } from "@reelhouse/db/schema";
import { db } from "@/db";
import { mediaRoot } from "./media";

/** A worker that hasn't checked in for this long is shown as offline. */
const ONLINE_SECONDS = 30;

export type LibraryRow = {
  film: Film;
  status: MediaStatus | "none";
  qualities: string[];
  bytes: number;
  subtitles: number;
  markers: { intro: boolean; credits: boolean; manual: boolean };
  updatedAt: Date | null;
  job: { status: JobStatus; progress: number; step: string | null } | null;
};

export type JobRow = {
  id: string; titleId: string; name: string; status: JobStatus; step: string | null; progress: number;
  attempts: number; maxAttempts: number; error: string | null; lockedBy: string | null;
  createdAt: Date; finishedAt: Date | null; heartbeatAt: Date | null; runAfter: Date;
};

export type WorkerRow = { id: string; encoder: string; jobId: string | null; startedAt: Date; seenAt: Date; online: boolean };

/** Every catalog film with what the pipeline has made for it. */
export async function getLibrary(): Promise<LibraryRow[]> {
  const [assets, subs, marks, live] = await Promise.all([
    db.select().from(mediaAssets),
    db.select({ titleId: subtitleTracks.titleId, n: sql<number>`count(*)::int` }).from(subtitleTracks).groupBy(subtitleTracks.titleId),
    db.select().from(titleMarkers),
    db.execute<{ title_id: string; status: JobStatus; progress: number; step: string | null }>(sql`
      select distinct on (title_id) title_id, status, progress, step from transcode_jobs
      where status in ('queued', 'running') order by title_id, created_at desc`),
  ]);
  const by = <T extends { titleId: string }>(rows: T[]) => new Map(rows.map((r) => [r.titleId, r]));
  const a = by(assets), s = by(subs), m = by(marks);
  const j = new Map(live.rows.map((r) => [r.title_id, r]));
  return FILMS.map((film) => {
    const asset = a.get(film.id), mark = m.get(film.id), job = j.get(film.id);
    return {
      film,
      status: asset?.status ?? "none",
      qualities: asset?.renditions.map((r) => r.name) ?? [],
      bytes: asset?.bytes ?? 0,
      subtitles: s.get(film.id)?.n ?? 0,
      markers: { intro: mark?.introEnd != null, credits: mark?.creditsStart != null, manual: mark?.source === "manual" },
      updatedAt: asset?.updatedAt ?? null,
      job: job ? { status: job.status, progress: job.progress, step: job.step } : null,
    };
  });
}

export async function getJobs(filter: "active" | "failed" | "all" = "all", limit = 100): Promise<JobRow[]> {
  const where = filter === "active" ? sql`status in ('queued', 'running')` : filter === "failed" ? sql`status in ('failed', 'cancelled')` : sql`true`;
  const rows = await db.select().from(transcodeJobs).where(where)
    .orderBy(sql`case status when 'running' then 0 when 'queued' then 1 else 2 end`, desc(transcodeJobs.createdAt)).limit(limit);
  return rows.map((r) => ({ ...r, name: getFilm(r.titleId)?.name ?? r.titleId }));
}

export async function getWorkers(): Promise<WorkerRow[]> {
  const rows = await db.select().from(transcodeWorkers).orderBy(desc(transcodeWorkers.seenAt));
  const now = Date.now();
  return rows
    .map((w) => ({ ...w, online: now - w.seenAt.getTime() < ONLINE_SECONDS * 1000 }))
    // Forget workers that have been gone a day; they were most likely replaced.
    .filter((w) => w.online || now - w.seenAt.getTime() < 86_400_000);
}

export async function getFilmStudio(id: string) {
  const film = getFilm(id);
  if (!film) return null;
  const [[asset], tracks, [markers], jobs, activity] = await Promise.all([
    db.select().from(mediaAssets).where(eq(mediaAssets.titleId, id)),
    db.select().from(subtitleTracks).where(eq(subtitleTracks.titleId, id)),
    db.select().from(titleMarkers).where(eq(titleMarkers.titleId, id)),
    db.select().from(transcodeJobs).where(eq(transcodeJobs.titleId, id)).orderBy(desc(transcodeJobs.createdAt)).limit(5),
    db.select().from(studioAudit).where(eq(studioAudit.titleId, id)).orderBy(desc(studioAudit.createdAt)).limit(10),
  ]);
  return { film, asset: asset ?? null, tracks, markers: markers ?? null, jobs, activity };
}

export async function getActivity(page = 0, size = 50) {
  const rows = await db.select().from(studioAudit).orderBy(desc(studioAudit.createdAt)).limit(size + 1).offset(page * size);
  return { rows: rows.slice(0, size), more: rows.length > size };
}

export type Overview = Awaited<ReturnType<typeof getOverview>>;

/** The numbers on the studio's front page. */
export async function getOverview() {
  const [library, jobStats, audience, daily, top, recent, workers, free] = await Promise.all([
    getLibrary(),
    db.execute<{ running: number; queued: number; failed_day: number; done_day: number; avg_seconds: number | null }>(sql`
      select
        count(*) filter (where status = 'running')::int as running,
        count(*) filter (where status = 'queued')::int as queued,
        count(*) filter (where status = 'failed' and finished_at > now() - interval '1 day')::int as failed_day,
        count(*) filter (where status = 'done' and finished_at > now() - interval '1 day')::int as done_day,
        avg(extract(epoch from finished_at - created_at)) filter (where status = 'done')::float as avg_seconds
      from transcode_jobs`).then((r) => r.rows[0]),
    db.execute<{ users: number; profiles: number; kids: number; watching: number }>(sql`
      select (select count(*) from users)::int as users,
             (select count(*) from profiles)::int as profiles,
             (select count(*) from profiles where kids)::int as kids,
             (select count(distinct profile_id) from progress where updated_at > now() - interval '7 days')::int as watching`).then((r) => r.rows[0]),
    // How many films people pressed play on, per day, for the last two weeks.
    db.execute<{ day: string; plays: number }>(sql`
      select to_char(d, 'YYYY-MM-DD') as day, coalesce(count(p.title_id), 0)::int as plays
      from generate_series(current_date - 13, current_date, interval '1 day') d
      left join progress p on p.updated_at::date = d::date
      group by d order by d`).then((r) => r.rows),
    db.execute<{ title_id: string; viewers: number; finished: number; likes: number }>(sql`
      select p.title_id, count(*)::int as viewers,
             count(*) filter (where p.position >= p.duration * 0.9)::int as finished,
             (select count(*) from ratings r where r.title_id = p.title_id and r.value > 0)::int as likes
      from progress p group by p.title_id order by viewers desc, likes desc limit 5`).then((r) => r.rows),
    db.select().from(studioAudit).orderBy(desc(studioAudit.createdAt)).limit(6),
    getWorkers(),
    fs.statfs(mediaRoot()).then((s) => s.bavail * s.bsize).catch(() => null),
  ]);
  const count = (s: LibraryRow["status"]) => library.filter((r) => r.status === s).length;
  return {
    films: library.length,
    ready: count("ready"),
    inProgress: count("queued") + count("processing"),
    failed: count("failed"),
    none: count("none"),
    bytes: library.reduce((s, r) => s + r.bytes, 0),
    freeBytes: free,
    subtitled: library.filter((r) => r.subtitles > 0).length,
    jobs: jobStats,
    audience,
    daily,
    top: top.map((t) => ({ ...t, name: getFilm(t.title_id)?.name ?? t.title_id })),
    recent,
    workers,
  };
}
