import type { Rendition } from "@reelhouse/core/media";

export const SEGMENT_SECONDS = 6;

export type HlsPlan = {
  input: string;
  inputFlags: string[];
  outDir: string;
  renditions: Rendition[];
  hasAudio: boolean;
  encoder: "libx264" | "h264_videotoolbox";
};

/**
 * One ffmpeg run that decodes the source once and writes every rendition as
 * fragmented-MP4 HLS, plus a master playlist.
 *
 * Keyframes land on the same 6-second marks in every rendition, so the player can
 * switch quality at any segment boundary without a glitch.
 */
export function hlsArgs(p: HlsPlan): string[] {
  const n = p.renditions.length;
  const split = `[0:v]split=${n}${p.renditions.map((_, i) => `[s${i}]`).join("")}`;
  const scales = p.renditions.map((r, i) => `[s${i}]scale=${r.width}:${r.height}:flags=bicubic,setsar=1,format=yuv420p[v${i}]`);
  const args = ["-hide_banner", "-v", "error", "-nostats", "-progress", "pipe:1", "-y", ...p.inputFlags, "-i", p.input, "-filter_complex", [split, ...scales].join(";")];

  p.renditions.forEach((r, i) => {
    args.push("-map", `[v${i}]`, `-b:v:${i}`, `${r.videoKbps}k`, `-maxrate:v:${i}`, `${r.maxKbps}k`, `-bufsize:v:${i}`, `${r.bufferKbits}k`);
  });
  if (p.encoder === "libx264") args.push("-c:v", "libx264", "-preset", "veryfast", "-profile:v", "high", "-sc_threshold", "0");
  else args.push("-c:v", "h264_videotoolbox", "-profile:v", "high", "-allow_sw", "1");
  args.push("-force_key_frames", `expr:gte(t,n_forced*${SEGMENT_SECONDS})`);

  if (p.hasAudio) {
    p.renditions.forEach((r, i) => args.push("-map", "0:a:0", `-b:a:${i}`, `${r.audioKbps}k`));
    args.push("-c:a", "aac", "-ac", "2", "-ar", "48000");
  }

  const streams = p.renditions.map((r, i) => `v:${i}${p.hasAudio ? `,a:${i}` : ""},name:${r.name}`).join(" ");
  args.push(
    "-f", "hls", "-hls_time", String(SEGMENT_SECONDS), "-hls_playlist_type", "vod", "-hls_flags", "independent_segments",
    "-hls_segment_type", "fmp4", "-hls_fmp4_init_filename", "init.mp4",
    "-hls_segment_filename", `${p.outDir}/%v/seg_%05d.m4s`,
    "-master_pl_name", "master.m3u8", "-var_stream_map", streams,
    `${p.outDir}/%v/index.m3u8`,
  );
  return args;
}

/** Thumbnail sheets and black-frame detection, in one pass over the smallest rendition. */
export function analysisArgs(o: { input: string; sheetPattern: string; interval: number; width: number; height: number; columns: number; rows: number }): string[] {
  return [
    "-hide_banner", "-nostats", "-progress", "pipe:1", "-y", "-i", o.input,
    "-filter_complex",
    `[0:v]split=2[a][b];[a]fps=1/${o.interval},scale=${o.width}:${o.height},tile=${o.columns}x${o.rows}[t];[b]blackdetect=d=0.3:pix_th=0.10,nullsink`,
    "-map", "[t]", "-q:v", "5", "-fps_mode", "passthrough", o.sheetPattern,
  ];
}
