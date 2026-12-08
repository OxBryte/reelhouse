import os from "node:os";
import path from "node:path";

// Share the web app's local settings, so one file configures both.
try { process.loadEnvFile(path.resolve(import.meta.dirname, "../../../apps/web/.env.local")); } catch {}

const num = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

export const env = {
  databaseUrl: process.env.DATABASE_URL ?? "",
  /** Where finished media lives. Relative paths are from the repo root. */
  mediaDir: path.resolve(import.meta.dirname, "../../..", process.env.MEDIA_DIR ?? ".media"),
  /** libx264 (portable, best quality per bit) or h264_videotoolbox (Apple hardware, fast). */
  encoder: (process.env.TRANSCODE_ENCODER ?? "libx264") as "libx264" | "h264_videotoolbox",
  workerId: process.env.WORKER_ID ?? `${os.hostname()}:${process.pid}`,
  pollMs: num("TRANSCODE_POLL_MS", 5000),
  /** A running job whose heartbeat is older than this is treated as abandoned. */
  staleAfterSec: num("TRANSCODE_STALE_SEC", 600),
  /** Disk to leave free after a job, in bytes. */
  reserveBytes: num("TRANSCODE_RESERVE_GB", 2) * 1024 ** 3,
};
