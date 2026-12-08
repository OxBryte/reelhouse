import { sql } from "drizzle-orm";
import type { Db } from "@reelhouse/db";
import { enqueueTranscodes, JOBS_CHANNEL } from "@reelhouse/db/jobs";
import { nextRunDelay } from "./queue-policy";

export type Job = { id: string; titleId: string; attempts: number; maxAttempts: number };
const CHANNEL = JOBS_CHANNEL;

type Row = { id: string; title_id: string; attempts: number; max_attempts: number };
const toJob = (r: Row): Job => ({ id: r.id, titleId: r.title_id, attempts: r.attempts, maxAttempts: r.max_attempts });

export class Queue {
  constructor(private readonly db: Db, private readonly workerId: string) {}

  /** Adds jobs, skipping titles that already have one waiting or running. */
  enqueue(titleIds: string[]): Promise<string[]> {
    return enqueueTranscodes(this.db, titleIds);
  }

  /** Takes the oldest ready job. SKIP LOCKED lets many workers share the queue safely. */
  async claim(): Promise<Job | null> {
    const r = await this.db.execute<Row>(sql`
      update transcode_jobs set status = 'running', attempts = attempts + 1, locked_by = ${this.workerId},
        heartbeat_at = now(), step = 'starting', progress = 0, error = null
      where id = (
        select id from transcode_jobs where status = 'queued' and run_after <= now()
        order by created_at limit 1 for update skip locked)
      returning id, title_id, attempts, max_attempts`);
    return r.rows[0] ? toJob(r.rows[0]) : null;
  }

  /** Records progress. Returns false if someone cancelled the job meanwhile. */
  async heartbeat(job: Job, step: string, progress: number): Promise<boolean> {
    const r = await this.db.execute(sql`
      update transcode_jobs set step = ${step}, progress = ${Math.min(1, Math.max(0, progress))}, heartbeat_at = now()
      where id = ${job.id} and status = 'running' and locked_by = ${this.workerId} returning id`);
    return r.rows.length > 0;
  }

  async complete(job: Job) {
    await this.db.execute(sql`
      update transcode_jobs set status = 'done', step = 'done', progress = 1, finished_at = now(), locked_by = null
      where id = ${job.id} and status = 'running'`);
  }

  /** Retries later with backoff, or gives up once attempts run out. */
  async fail(job: Job, error: string): Promise<"retry" | "failed"> {
    const final = job.attempts >= job.maxAttempts;
    await this.db.execute(sql`
      update transcode_jobs set
        status = ${final ? "failed" : "queued"}, error = ${error.slice(0, 2000)}, locked_by = null,
        run_after = now() + make_interval(secs => ${nextRunDelay(job.attempts)}),
        finished_at = ${final ? sql`now()` : null}
      where id = ${job.id} and status = 'running'`);
    if (final) await this.db.execute(sql`update media_assets set status = case when revision > 0 then 'ready' else 'failed' end, updated_at = now() where title_id = ${job.titleId}`);
    return final ? "failed" : "retry";
  }

  /** Puts a job back untouched, as when the worker is asked to stop. */
  async release(job: Job) {
    await this.db.execute(sql`
      update transcode_jobs set status = 'queued', attempts = greatest(0, attempts - 1), locked_by = null, step = null
      where id = ${job.id} and status = 'running'`);
  }

  /** Tells the studio this worker is alive, and what it's working on. */
  async checkIn(encoder: string, jobId: string | null) {
    await this.db.execute(sql`
      insert into transcode_workers (id, encoder, job_id) values (${this.workerId}, ${encoder}, ${jobId})
      on conflict (id) do update set encoder = excluded.encoder, job_id = excluded.job_id, seen_at = now()`);
  }

  async checkOut() {
    await this.db.execute(sql`delete from transcode_workers where id = ${this.workerId}`);
  }

  /** Requeues jobs whose worker vanished without a word. */
  async recoverStale(staleAfterSec: number): Promise<number> {
    const r = await this.db.execute(sql`
      update transcode_jobs set
        status = case when attempts >= max_attempts then 'failed' else 'queued' end,
        error = 'The worker stopped responding', locked_by = null
      where status = 'running' and heartbeat_at < now() - make_interval(secs => ${staleAfterSec})
      returning id`);
    return r.rows.length;
  }
}

export { CHANNEL };
