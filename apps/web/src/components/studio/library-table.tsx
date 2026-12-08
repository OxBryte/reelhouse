"use client";
import { Captions, Search, SkipForward } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { runtime } from "@reelhouse/core/format";
import type { LibraryRow } from "@/lib/studio";
import { queueSelected, type StudioResult } from "@/lib/studio-actions";
import { bytes } from "@/lib/studio-format";
import { MediaBadge, Meter } from "./ui";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "ready", label: "Streaming" },
  { id: "busy", label: "In progress" },
  { id: "none", label: "Archive only" },
  { id: "failed", label: "Failed" },
] as const;
type Filter = (typeof FILTERS)[number]["id"];
type Sort = "name" | "year" | "size" | "length";

const matches = (r: LibraryRow, f: Filter) =>
  f === "all" || (f === "busy" ? r.status === "queued" || r.status === "processing" || r.job != null : r.status === f);

export function LibraryTable({ rows }: { rows: LibraryRow[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("name");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [result, action, pending] = useActionState<StudioResult, FormData>(queueSelected, {});

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => matches(r, filter) && (!q || r.film.name.toLowerCase().includes(q) || r.film.id.includes(q)));
    const by: Record<Sort, (a: LibraryRow, b: LibraryRow) => number> = {
      name: (a, b) => a.film.name.localeCompare(b.film.name),
      year: (a, b) => (a.film.year ?? 0) - (b.film.year ?? 0),
      size: (a, b) => b.bytes - a.bytes,
      length: (a, b) => b.film.duration - a.film.duration,
    };
    return list.sort(by[sort]);
  }, [rows, filter, query, sort]);

  const allShown = shown.length > 0 && shown.every((r) => picked.has(r.film.id));
  const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setPicked((p) => { const n = new Set(p); for (const r of shown) if (allShown) n.delete(r.film.id); else n.add(r.film.id); return n; });

  return (
    <form action={action}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => {
            const n = rows.filter((r) => matches(r, f.id)).length;
            return (
              <button type="button" key={f.id} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
                className={`min-h-9 rounded-full px-3.5 text-sm font-medium ring-1 ring-inset ${filter === f.id ? "bg-screen text-black ring-screen" : "text-dim ring-screen/20 hover:text-screen"}`}>
                {f.label} <span className="tabular-nums opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        <label className="relative ml-auto w-full sm:w-64">
          <span className="sr-only">Search films</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-dim" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search films" className="field !min-h-10 !pl-9 !text-sm" />
        </label>
        <label className="flex items-center gap-2 text-sm text-dim">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="min-h-10 rounded border border-screen/20 bg-house px-2 text-screen">
            <option value="name">Name</option><option value="year">Year</option><option value="length">Length</option><option value="size">Size</option>
          </select>
        </label>
      </div>

      <div className="sticky top-0 z-10 mb-3 flex min-h-12 flex-wrap items-center gap-3 rounded-md bg-curtain/80 px-4 py-2 backdrop-blur">
        <p className="text-sm">{picked.size ? `${picked.size} selected` : "Select films to convert them"}</p>
        {[...picked].map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
        <button className="btn btn-main !min-h-9 text-sm" disabled={!picked.size || pending}>{pending ? "Queuing…" : "Convert selected"}</button>
        {picked.size > 0 && <button type="button" className="text-sm text-dim hover:text-screen" onClick={() => setPicked(new Set())}>Clear</button>}
        <p role="status" className={`text-sm ${result.error ? "text-alarm" : "text-dim"}`}>{result.error ?? result.ok}</p>
      </div>

      <div className="overflow-x-auto rounded-lg ring-1 ring-screen/10">
        <table className="w-full min-w-[56rem] text-left text-sm">
          <thead className="bg-velvet text-dim">
            <tr>
              <th className="w-10 p-3"><input type="checkbox" aria-label="Select all shown films" checked={allShown} onChange={toggleAll} className="size-4 accent-bulb" /></th>
              <th className="p-3 font-medium">Film</th>
              <th className="p-3 font-medium">Status</th>
              <th className="p-3 font-medium">Qualities</th>
              <th className="p-3 font-medium">Extras</th>
              <th className="p-3 text-right font-medium">Size</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-screen/10">
            {shown.map((r) => (
              <tr key={r.film.id} className={picked.has(r.film.id) ? "bg-screen/5" : "hover:bg-screen/[0.03]"}>
                <td className="p-3"><input type="checkbox" aria-label={`Select ${r.film.name}`} checked={picked.has(r.film.id)} onChange={() => toggle(r.film.id)} className="size-4 accent-bulb" /></td>
                <td className="p-3">
                  <Link href={`/studio/films/${r.film.id}`} className="flex items-center gap-3 hover:underline">
                    <span className="relative aspect-video w-20 shrink-0 overflow-hidden rounded bg-curtain">
                      {r.film.backdrop && <Image src={r.film.backdrop} alt="" fill sizes="80px" className="object-cover" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{r.film.name}</span>
                      <span className="block text-dim">{r.film.year ?? "—"} · {runtime(r.film.duration)}</span>
                    </span>
                  </Link>
                </td>
                <td className="p-3">
                  <div className="w-36 space-y-1.5">
                    <MediaBadge status={r.job?.status === "running" ? "processing" : r.status} />
                    {r.job?.status === "running" && <Meter value={r.job.progress} tone="sky" />}
                  </div>
                </td>
                <td className="p-3 text-dim">{r.qualities.length ? r.qualities.join(" · ") : "—"}</td>
                <td className="p-3">
                  <span className="flex items-center gap-3 text-dim">
                    <span title={`${r.subtitles} subtitle track${r.subtitles === 1 ? "" : "s"}`} className={`flex items-center gap-1 ${r.subtitles ? "text-screen" : ""}`}><Captions size={16} /> {r.subtitles}</span>
                    <span title={r.markers.intro ? "Has Skip Intro" : "No intro marker"} className={`flex items-center gap-1 ${r.markers.intro ? "text-screen" : ""}`}><SkipForward size={16} /> {r.markers.intro ? "Intro" : "—"}</span>
                    {r.markers.manual && <span className="text-xs">edited</span>}
                  </span>
                </td>
                <td className="p-3 text-right tabular-nums text-dim">{bytes(r.bytes)}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={6} className="p-10 text-center text-dim">No films match.</td></tr>}
          </tbody>
        </table>
      </div>
    </form>
  );
}
