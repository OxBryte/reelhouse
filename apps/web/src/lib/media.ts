import "server-only";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { mediaAssets, subtitleTracks, titleMarkers } from "@reelhouse/db/schema";
import { db } from "@/db";
import { allowedRung } from "@reelhouse/core/plans";
import { mediaToken } from "./media-token";

export type Stream = {
  hls: string;
  thumbnails: string | null;
  subtitles: { id: string; lang: string; label: string; src: string }[];
  markers: { introStart: number | null; introEnd: number | null; creditsStart: number | null } | null;
  qualities: { name: string; height: number }[];
};

/** Finished media lives here, outside the app, as the transcoder writes it. */
export const mediaRoot = () => path.resolve(/* turbopackIgnore: true */ process.cwd(), "../..", process.env.MEDIA_DIR ?? ".media");

/** Signed links to a title's adaptive stream and extras, or null if it hasn't been converted yet. */
export async function getStream(titleId: string, maxHeight: number): Promise<Stream | null> {
  const [asset] = await db.select().from(mediaAssets).where(and(eq(mediaAssets.titleId, titleId), eq(mediaAssets.status, "ready"))).limit(1);
  if (!asset || asset.revision < 1 || !process.env.MEDIA_SECRET) return null;
  const [tracks, [markers]] = await Promise.all([
    db.select().from(subtitleTracks).where(eq(subtitleTracks.titleId, titleId)),
    db.select().from(titleMarkers).where(eq(titleMarkers.titleId, titleId)).limit(1),
  ]);
  const base = `/media/${titleId}/${mediaToken(titleId, asset.revision, maxHeight)}`;
  return {
    hls: `${base}/master.m3u8`,
    thumbnails: asset.thumbnails ? `${base}/thumbs/thumbs.vtt` : null,
    // Person-made tracks first, then machine transcripts.
    subtitles: tracks.sort((a, b) => Number(a.auto) - Number(b.auto) || a.label.localeCompare(b.label))
      .map((t) => ({ id: `${t.lang}${t.auto ? "-auto" : ""}`, lang: t.lang, label: t.label, src: `${base}/${t.file}` })),
    markers: markers ? { introStart: markers.introStart, introEnd: markers.introEnd, creditsStart: markers.creditsStart } : null,
    qualities: asset.renditions.filter((r) => allowedRung(r.name, maxHeight)).map((r) => ({ name: r.name, height: r.height })),
  };
}
