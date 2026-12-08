"use server";
import fs from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getFilm } from "@reelhouse/core/catalog";
import { LANGUAGES, languageLabel, srtToVtt } from "@reelhouse/core/media";
import { cancelTranscode, enqueueTranscodes } from "@reelhouse/db";
import { mediaAssets, studioAudit, subtitleTracks, titleMarkers, transcodeJobs } from "@reelhouse/db/schema";
import { db } from "@/db";
import { mediaRoot } from "./media";
import { requireAdmin } from "./session";
import { parseClock } from "./studio-format";

export type StudioResult = { ok?: string; error?: string };

async function audit(action: string, titleId: string | null, detail?: Record<string, unknown>) {
  const user = await requireAdmin();
  await db.insert(studioAudit).values({ userId: user.id, email: user.email, action, titleId, detail });
}

const refresh = (titleId?: string) => {
  revalidatePath("/studio", "layout");
  if (titleId) revalidatePath(`/watch/${titleId}`);
};

export async function queueFilms(ids: string[]): Promise<StudioResult> {
  await requireAdmin();
  const valid = [...new Set(ids)].filter((id) => getFilm(id));
  if (!valid.length) return { error: "Pick at least one film." };
  const added = await enqueueTranscodes(db, valid);
  for (const id of added) await audit("media.queue", id);
  refresh();
  if (!added.length) return { ok: "Those films are already queued or converting." };
  const skipped = valid.length - added.length;
  return { ok: `Queued ${added.length} film${added.length === 1 ? "" : "s"}${skipped ? `; ${skipped} already in the queue` : ""}.` };
}

/** Form version, for the library's checkboxes. */
export async function queueSelected(_: StudioResult, form: FormData): Promise<StudioResult> {
  return queueFilms(form.getAll("ids").map(String));
}

export async function cancelJob(jobId: string): Promise<StudioResult> {
  await requireAdmin();
  if (!z.uuid().safeParse(jobId).success) return { error: "Unknown job." };
  const titleId = await cancelTranscode(db, jobId);
  if (!titleId) return { error: "That job already finished." };
  await audit("job.cancel", titleId, { jobId });
  refresh(titleId);
  return { ok: "Cancelled." };
}

export async function retryJob(jobId: string): Promise<StudioResult> {
  await requireAdmin();
  if (!z.uuid().safeParse(jobId).success) return { error: "Unknown job." };
  const [job] = await db.select().from(transcodeJobs).where(eq(transcodeJobs.id, jobId));
  if (!job || !["failed", "cancelled"].includes(job.status)) return { error: "Only failed or cancelled jobs can be retried." };
  const added = await enqueueTranscodes(db, [job.titleId]);
  if (!added.length) return { error: "This film already has a conversion waiting." };
  await audit("job.retry", job.titleId, { from: jobId });
  refresh(job.titleId);
  return { ok: "Queued again." };
}

const markerForm = z.object({ introStart: z.string(), introEnd: z.string(), creditsStart: z.string() });

export async function saveMarkers(titleId: string, _: StudioResult, form: FormData): Promise<StudioResult> {
  await requireAdmin();
  const film = getFilm(titleId);
  if (!film) return { error: "Unknown film." };
  const raw = markerForm.parse(Object.fromEntries(form));
  const introStart = parseClock(raw.introStart), introEnd = parseClock(raw.introEnd), creditsStart = parseClock(raw.creditsStart);
  const [asset] = await db.select({ duration: mediaAssets.duration }).from(mediaAssets).where(eq(mediaAssets.titleId, titleId));
  const length = asset?.duration ?? film.duration;
  const values = [introStart, introEnd, creditsStart];
  if (values.some((v) => Number.isNaN(v))) return { error: "Write times as minutes:seconds, like 1:05." };
  if (values.some((v) => v != null && (v < 0 || v > length))) return { error: `Times must fall inside the film (0:00 to ${Math.floor(length / 60)}:${String(Math.floor(length % 60)).padStart(2, "0")}).` };
  if ((introStart == null) !== (introEnd == null)) return { error: "Give the intro both a start and an end, or leave both empty." };
  if (introStart != null && introEnd != null && introEnd - introStart < 3) return { error: "The intro must end at least 3 seconds after it starts." };
  if (creditsStart != null && introEnd != null && creditsStart <= introEnd) return { error: "The credits must start after the intro ends." };
  const row = { introStart, introEnd, creditsStart, source: "manual" as const, updatedAt: new Date() };
  await db.insert(titleMarkers).values({ titleId, ...row }).onConflictDoUpdate({ target: titleMarkers.titleId, set: row });
  await audit("markers.save", titleId, { introStart, introEnd, creditsStart });
  refresh(titleId);
  return { ok: "Saved. Viewers see the new markers next time they press play." };
}

/** Goes back to what the worker detected, and lets future conversions update the markers again. */
export async function resetMarkers(titleId: string): Promise<StudioResult> {
  await requireAdmin();
  if (!getFilm(titleId)) return { error: "Unknown film." };
  const [asset] = await db.select({ detected: mediaAssets.detected }).from(mediaAssets).where(eq(mediaAssets.titleId, titleId));
  const found = asset?.detected ?? { introStart: null, introEnd: null, creditsStart: null };
  const row = { ...found, source: "auto" as const, updatedAt: new Date() };
  await db.insert(titleMarkers).values({ titleId, ...row }).onConflictDoUpdate({ target: titleMarkers.titleId, set: row });
  await audit("markers.reset", titleId);
  refresh(titleId);
  return { ok: "Back to the detected markers." };
}

const MAX_SUBTITLE_BYTES = 2_000_000;

export async function uploadSubtitles(titleId: string, _: StudioResult, form: FormData): Promise<StudioResult> {
  await requireAdmin();
  if (!getFilm(titleId)) return { error: "Unknown film." };
  const lang = String(form.get("lang") ?? "");
  const file = form.get("file");
  if (!(lang in LANGUAGES)) return { error: "Pick a language." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a .srt or .vtt file." };
  if (file.size > MAX_SUBTITLE_BYTES) return { error: "That file is over 2 MB, which is far more than subtitles need." };
  if (!/\.(srt|vtt)$/i.test(file.name)) return { error: "Only .srt and .vtt files work." };
  const text = (await file.text()).replace(/^﻿/, "");
  const vtt = text.trimStart().startsWith("WEBVTT") ? text : srtToVtt(text);
  const cues = (vtt.match(/-->/g) ?? []).length;
  if (!cues) return { error: "No subtitle lines found. Is it really a subtitle file?" };
  // Nothing from the file reaches the page as markup: browsers render cue text as plain text.

  const dir = path.join(mediaRoot(), titleId, "uploads");
  await fs.mkdir(dir, { recursive: true });
  const name = `${lang}-${Date.now()}.vtt`;
  await fs.writeFile(path.join(dir, name), vtt);
  const [old] = await db.select().from(subtitleTracks).where(and(eq(subtitleTracks.titleId, titleId), eq(subtitleTracks.lang, lang), eq(subtitleTracks.auto, false)));
  const row = { label: languageLabel(lang), file: `uploads/${name}`, source: "upload" as const };
  await db.insert(subtitleTracks).values({ titleId, lang, auto: false, ...row })
    .onConflictDoUpdate({ target: [subtitleTracks.titleId, subtitleTracks.lang, subtitleTracks.auto], set: row });
  if (old?.file.startsWith("uploads/")) await fs.rm(path.join(mediaRoot(), titleId, old.file), { force: true });
  await audit("subtitle.upload", titleId, { lang, cues, replaced: old ? old.source : null });
  refresh(titleId);
  return { ok: `Added ${languageLabel(lang)} subtitles (${cues} lines).` };
}

export async function deleteSubtitles(titleId: string, lang: string, auto: boolean): Promise<StudioResult> {
  await requireAdmin();
  const [gone] = await db.delete(subtitleTracks)
    .where(and(eq(subtitleTracks.titleId, titleId), eq(subtitleTracks.lang, lang), eq(subtitleTracks.auto, auto))).returning();
  if (!gone) return { error: "Already removed." };
  if (gone.file.startsWith("uploads/")) await fs.rm(path.join(mediaRoot(), titleId, gone.file), { force: true });
  await audit("subtitle.delete", titleId, { lang, auto, source: gone.source });
  refresh(titleId);
  return { ok: `Removed ${gone.label}.` };
}
