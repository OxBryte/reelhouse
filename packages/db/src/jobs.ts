import { sql } from "drizzle-orm";
import type { Db } from "./index";

export const JOBS_CHANNEL = "transcode_jobs";

/**
 * Queues conversion jobs, skipping titles that already have one waiting or running,
 * and wakes any idle worker. Returns the titles that were actually added.
 */
export async function enqueueTranscodes(db: Db, titleIds: string[]): Promise<string[]> {
  const added: string[] = [];
  for (const id of titleIds) {
    const r = await db.execute<{ id: string }>(sql`
      insert into transcode_jobs (title_id) values (${id})
      on conflict (title_id) where status in ('queued', 'running') do nothing
      returning id`);
    if (!r.rows.length) continue;
    added.push(id);
    // A title that already plays keeps playing its current version until the new one is ready.
    await db.execute(sql`
      insert into media_assets (title_id, status) values (${id}, 'queued')
      on conflict (title_id) do update set status = case when media_assets.status = 'ready' then 'ready' else 'queued' end, updated_at = now()`);
  }
  if (added.length) await db.execute(sql`select pg_notify(${JOBS_CHANNEL}, ${added.join(",")})`);
  return added;
}

/** Stops a job. A running worker notices at its next heartbeat and drops the work. */
export async function cancelTranscode(db: Db, jobId: string): Promise<string | null> {
  const r = await db.execute<{ title_id: string }>(sql`
    update transcode_jobs set status = 'cancelled', error = 'Cancelled in the studio', locked_by = null, finished_at = now()
    where id = ${jobId} and status in ('queued', 'running') returning title_id`);
  const titleId = r.rows[0]?.title_id ?? null;
  if (titleId) {
    // A film that was already streaming keeps its current version; one that never was goes back to the Archive copy.
    await db.execute(sql`update media_assets set status = 'ready', updated_at = now() where title_id = ${titleId} and revision > 0`);
    await db.execute(sql`delete from media_assets where title_id = ${titleId} and revision = 0`);
  }
  return titleId;
}
