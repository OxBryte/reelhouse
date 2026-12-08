import { spawn } from "node:child_process";
import { parseProgress } from "@reelhouse/core/media";

export type Probe = { duration: number; width: number; height: number; fps: number; hasAudio: boolean };

export class FfmpegError extends Error {
  constructor(message: string, readonly stderr: string) {
    super(message);
  }
}

type RunOptions = { signal?: AbortSignal; onProgress?: (seconds: number) => void; timeoutMs?: number };

/** Runs a tool, keeps the tail of its log, and reports `-progress` positions as they arrive. */
export function run(bin: "ffmpeg" | "ffprobe", args: string[], opts: RunOptions = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (opts.signal?.aborted) return reject(new Error("Stopped"));
    const child = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    const keep = (s: string, add: string, max: number) => (s + add).slice(-max);
    child.stdout.setEncoding("utf8").on("data", (d: string) => {
      stdout = keep(stdout, d, 1_000_000);
      if (opts.onProgress) {
        const { seconds } = parseProgress(d);
        if (seconds !== null) opts.onProgress(seconds);
      }
    });
    child.stderr.setEncoding("utf8").on("data", (d: string) => { stderr = keep(stderr, d, 2_000_000); });
    const stop = () => child.kill("SIGKILL");
    opts.signal?.addEventListener("abort", stop, { once: true });
    const timer = opts.timeoutMs ? setTimeout(stop, opts.timeoutMs) : undefined;
    child.on("error", (e) => reject(new FfmpegError(`${bin} could not start: ${e.message}`, "")));
    child.on("close", (code) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", stop);
      if (opts.signal?.aborted) return reject(new Error("Stopped"));
      if (code === 0) return resolve({ stdout, stderr });
      const last = stderr.trim().split("\n").filter((l) => !l.includes("blackdetect")).slice(-3).join(" | ");
      reject(new FfmpegError(`${bin} exited with ${code}: ${last || "no message"}`, stderr));
    });
  });
}

/** Network options so a slow or flaky host doesn't kill a long job. */
export const inputFlags = (url: string) =>
  /^https?:/.test(url) ? ["-reconnect", "1", "-reconnect_streamed", "1", "-reconnect_on_network_error", "1", "-reconnect_delay_max", "10", "-rw_timeout", "30000000"] : [];

export async function probe(url: string, signal?: AbortSignal): Promise<Probe> {
  const { stdout } = await run("ffprobe", [...inputFlags(url), "-v", "error", "-print_format", "json", "-show_format", "-show_streams", url], { signal, timeoutMs: 120_000 });
  const data = JSON.parse(stdout) as {
    format: { duration?: string };
    streams: { codec_type: string; width?: number; height?: number; avg_frame_rate?: string; duration?: string }[];
  };
  const video = data.streams.find((s) => s.codec_type === "video" && s.width);
  if (!video?.width || !video.height) throw new Error("The source has no video stream");
  const [num, den] = (video.avg_frame_rate ?? "24/1").split("/").map(Number);
  const duration = Number(data.format.duration ?? video.duration);
  if (!(duration > 0)) throw new Error("Could not read the source's length");
  return {
    duration, width: video.width, height: video.height,
    fps: den > 0 && num > 0 ? Math.min(60, num / den) : 24,
    hasAudio: data.streams.some((s) => s.codec_type === "audio"),
  };
}
