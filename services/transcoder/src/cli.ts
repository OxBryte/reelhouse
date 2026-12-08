import { desc, sql } from "drizzle-orm";
import { FILMS } from "@reelhouse/core/catalog";
import { createDb } from "@reelhouse/db";
import { transcodeJobs } from "@reelhouse/db/schema";
import { env } from "./env";
import { Queue } from "./queue";

const HELP = `Usage: npm run jobs -w @reelhouse/transcoder -- <command>

  add <film-id>...   queue films (use "all" for the whole catalog)
  list               show recent jobs
  retry              requeue failed jobs now
`;

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const db = createDb(env.databaseUrl, 1);
  const queue = new Queue(db, "cli");
  if (cmd === "add") {
    const ids = args.includes("all") ? FILMS.map((f) => f.id) : args;
    const unknown = ids.filter((id) => !FILMS.some((f) => f.id === id));
    if (!ids.length || unknown.length) {
      console.error(unknown.length ? `Not in the catalog: ${unknown.join(", ")}` : HELP);
      process.exit(1);
    }
    const added = await queue.enqueue(ids);
    console.log(added.length ? `Queued: ${added.join(", ")}` : "Those films are already queued or running.");
  } else if (cmd === "list") {
    const rows = await db.select().from(transcodeJobs).orderBy(desc(transcodeJobs.createdAt)).limit(30);
    console.table(rows.map((r) => ({
      film: r.titleId, status: r.status, step: r.step ?? "", done: `${Math.round(r.progress * 100)}%`,
      tries: `${r.attempts}/${r.maxAttempts}`, error: (r.error ?? "").slice(0, 60),
    })));
  } else if (cmd === "retry") {
    const r = await db.execute(sql`update transcode_jobs set status = 'queued', attempts = 0, run_after = now(), error = null where status = 'failed' returning title_id`);
    console.log(`Requeued ${r.rows.length} job(s).`);
  } else {
    console.log(HELP);
  }
  process.exit(0);
}

main();
