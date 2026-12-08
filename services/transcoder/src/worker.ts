import pg from "pg";
import { createDb } from "@reelhouse/db";
import { env } from "./env";
import { log } from "./log";
import { cleanScratch, processJob } from "./pipeline";
import { CHANNEL, Queue, type Job } from "./queue";
import { LocalStorage } from "./storage";

const db = createDb(env.databaseUrl, 3);
const queue = new Queue(db, env.workerId);
const storage = new LocalStorage(env.mediaDir);

let stopping = false;
let current: { job: Job; controller: AbortController } | null = null;
let wake: (() => void) | null = null;

/** Sleeps until the poll interval passes or a NOTIFY says new work arrived. */
const idle = () => new Promise<void>((resolve) => {
  const t = setTimeout(resolve, env.pollMs);
  wake = () => { clearTimeout(t); resolve(); };
});

async function listen() {
  const client = new pg.Client({ connectionString: env.databaseUrl });
  client.on("error", (e) => log.warn("listen connection lost, polling only", { error: e.message }));
  await client.connect();
  await client.query(`listen ${CHANNEL}`);
  client.on("notification", () => wake?.());
  return client;
}

async function work(job: Job) {
  const controller = new AbortController();
  current = { job, controller };
  let last = 0;
  const report = async (step: string, progress: number) => {
    if (Date.now() - last < 2000 && progress < 1) return;
    last = Date.now();
    if (!(await queue.heartbeat(job, step, progress))) controller.abort();
    await queue.checkIn(env.encoder, job.id).catch(() => {});
  };
  const started = Date.now();
  try {
    await processJob(job, { db, storage, report, signal: controller.signal });
    await queue.complete(job);
    log.info("job done", { job: job.id, title: job.titleId, seconds: Math.round((Date.now() - started) / 1000) });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (stopping) {
      await queue.release(job);
      log.info("job handed back", { job: job.id });
    } else if (controller.signal.aborted) {
      log.warn("job cancelled", { job: job.id });
    } else {
      const outcome = await queue.fail(job, message);
      log.error("job failed", { job: job.id, title: job.titleId, attempt: job.attempts, outcome, error: message });
    }
  } finally {
    current = null;
  }
}

async function main() {
  if (!env.databaseUrl) throw new Error("DATABASE_URL is not set");
  await cleanScratch(env.mediaDir);
  const listener = await listen().catch((e: Error) => (log.warn("LISTEN unavailable, polling only", { error: e.message }), null));
  log.info("worker ready", { worker: env.workerId, media: env.mediaDir, encoder: env.encoder });
  let sweep = 0;
  while (!stopping) {
    if (Date.now() - sweep > 60_000) {
      sweep = Date.now();
      const n = await queue.recoverStale(env.staleAfterSec);
      if (n) log.warn("requeued abandoned jobs", { count: n });
    }
    await queue.checkIn(env.encoder, null).catch(() => {});
    const job = await queue.claim().catch((e: Error) => (log.error("claim failed", { error: e.message }), null));
    if (job) await work(job);
    else await idle();
  }
  await queue.checkOut().catch(() => {});
  await listener?.end();
  process.exit(0);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    if (stopping) process.exit(1);
    stopping = true;
    log.info("stopping", { signal });
    current?.controller.abort();
    wake?.();
  });
}

main().catch((e) => {
  log.error("worker crashed", { error: e instanceof Error ? e.message : String(e) });
  process.exit(1);
});
