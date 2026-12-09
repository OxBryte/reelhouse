import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { capPlaylist } from "@reelhouse/core/media";
import { allowedRung } from "@reelhouse/core/plans";
import { readToken } from "@/lib/media-token";
import { mediaRoot } from "@/lib/media";

const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".m4s": "video/iso.segment",
  ".mp4": "video/mp4",
  ".ts": "video/mp2t",
  ".vtt": "text/vtt; charset=utf-8",
  ".jpg": "image/jpeg",
};
const SAFE = /^[\w.-]+$/;

type Ctx = { params: Promise<{ titleId: string; token: string; path: string[] }> };

/** Serves one file of a converted title, if the link's signature checks out. */
export async function GET(req: Request, { params }: Ctx) {
  const { titleId, token, path: parts } = await params;
  const access = SAFE.test(titleId) ? readToken(titleId, token) : null;
  if (!access) return new Response("Link expired or invalid", { status: 403 });
  if (!parts.length || parts.length > 3 || !parts.every((p) => SAFE.test(p) && p !== "..")) return new Response("Not found", { status: 404 });
  const type = TYPES[path.extname(parts.at(-1)!)];
  if (!type) return new Response("Not found", { status: 404 });
  // Quality folders above the plan's cap are off limits, whatever the player asks for.
  if (/^\d+p$/.test(parts[0]) && !allowedRung(parts[0], access.cap)) return new Response("Not on your plan", { status: 403 });

  // Subtitles uploaded in the studio sit beside the revisions, so a reconversion keeps them.
  const root = parts[0] === "uploads" ? path.join(mediaRoot(), titleId) : path.join(mediaRoot(), titleId, `r${access.revision}`);
  const file = path.join(root, ...parts);
  if (!file.startsWith(root + path.sep)) return new Response("Not found", { status: 404 });
  const stat = await fs.promises.stat(file).catch(() => null);
  if (!stat?.isFile()) return new Response("Not found", { status: 404 });

  const headers = new Headers({
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    // A revision never changes once published, so it can be cached for good. Uploads can be replaced.
    "Cache-Control": parts[0] === "uploads" ? "private, no-cache" : "private, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  let start = 0, end = stat.size - 1, status = 200;
  if (range && (range[1] || range[2])) {
    start = range[1] ? Number(range[1]) : Math.max(0, stat.size - Number(range[2]));
    end = range[1] && range[2] ? Math.min(Number(range[2]), end) : end;
    if (start > end || start >= stat.size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
    status = 206;
    headers.set("Content-Range", `bytes ${start}-${end}/${stat.size}`);
  }
  if (parts.length === 1 && parts[0] === "master.m3u8") {
    const text = capPlaylist(await fs.promises.readFile(file, "utf8"), access.cap);
    headers.set("Content-Length", String(Buffer.byteLength(text)));
    headers.delete("Accept-Ranges");
    return new Response(req.method === "HEAD" ? null : text, { status: 200, headers });
  }
  headers.set("Content-Length", String(end - start + 1));
  if (req.method === "HEAD") return new Response(null, { status, headers });
  const body = Readable.toWeb(fs.createReadStream(file, { start, end })) as ReadableStream;
  return new Response(body, { status, headers });
}

export { GET as HEAD };

