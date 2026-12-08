"use client";
import { Trash2, Upload } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { deleteSubtitles, uploadSubtitles, type StudioResult } from "@/lib/studio-actions";

type Track = { lang: string; label: string; auto: boolean; source: "archive" | "upload"; src: string | null };

export function SubtitlePanel({ titleId, tracks, languages }: { titleId: string; tracks: Track[]; languages: [string, string][] }) {
  const form = useRef<HTMLFormElement>(null);
  const [result, upload, uploading] = useActionState<StudioResult, FormData>(async (prev, data) => {
    const r = await uploadSubtitles(titleId, prev, data);
    if (r.ok) form.current?.reset();
    return r;
  }, {});
  const [removing, startRemove] = useTransition();
  const [removed, setRemoved] = useState<StudioResult | null>(null);
  const message = removed ?? result;

  return (
    <div className="space-y-5">
      {tracks.length === 0 ? <p className="text-dim">No subtitles yet.</p> : (
        <ul className="divide-y divide-screen/10 rounded-md ring-1 ring-screen/10">
          {tracks.map((t) => (
            <li key={`${t.lang}-${t.auto}`} className="flex items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium">{t.label}</p>
                <p className="text-sm text-dim">
                  {t.source === "upload" ? "Uploaded in the studio" : "From the Internet Archive"}
                  {t.src && <> · <a href={t.src} target="_blank" rel="noreferrer" className="underline hover:text-screen">view file</a></>}
                </p>
              </div>
              <button className="icon-btn !size-10 !border-0 hover:!bg-bulb/30" disabled={removing} aria-label={`Remove ${t.label}`}
                onClick={() => { if (confirm(`Remove ${t.label} subtitles? Viewers will stop seeing them.`)) startRemove(async () => { setRemoved(await deleteSubtitles(titleId, t.lang, t.auto)); }); }}>
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form ref={form} action={upload} onSubmit={() => setRemoved(null)} className="space-y-3 rounded-md bg-black/30 p-4">
        <p className="font-medium">Add or replace a language</p>
        <div className="flex flex-wrap gap-3">
          <label className="flex-1">
            <span className="sr-only">Language</span>
            <select name="lang" required defaultValue="" className="field !min-h-11">
              <option value="" disabled>Language</option>
              {languages.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <label className="flex-[2]">
            <span className="sr-only">Subtitle file</span>
            <input name="file" type="file" required accept=".srt,.vtt,text/vtt" className="field !min-h-11 py-2 text-sm file:mr-3 file:rounded file:border-0 file:bg-curtain file:px-3 file:py-1 file:text-screen" />
          </label>
        </div>
        <p className="text-sm text-dim">.srt or .vtt, up to 2 MB. An upload replaces the Archive’s track for that language.</p>
        <button className="btn btn-main" disabled={uploading}><Upload size={16} /> {uploading ? "Uploading…" : "Upload"}</button>
        <p role="status" className={`text-sm ${message.error ? "text-alarm" : "text-dim"}`}>{message.error ?? message.ok}</p>
      </form>
    </div>
  );
}
