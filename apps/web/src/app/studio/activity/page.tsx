import type { Metadata } from "next";
import Link from "next/link";
import { getFilm } from "@reelhouse/core/catalog";
import { PageHead } from "@/components/studio/ui";
import { getActivity } from "@/lib/studio";
import { AUDIT_LABEL } from "@/lib/studio-format";

export const metadata: Metadata = { title: "Activity" };
type Props = { searchParams: Promise<{ page?: string }> };

function describe(detail: Record<string, unknown> | null) {
  if (!detail) return null;
  const parts = Object.entries(detail).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${typeof v === "number" ? Math.round(v * 10) / 10 : String(v)}`);
  return parts.length ? parts.join(", ") : null;
}

export default async function StudioActivity({ searchParams }: Props) {
  const page = Math.max(0, Math.min(1000, Number((await searchParams).page) || 0));
  const { rows, more } = await getActivity(page);
  return (
    <>
      <PageHead title="Activity" intro="Every change made in the studio, newest first." />
      <div className="overflow-x-auto rounded-lg ring-1 ring-screen/10">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="bg-velvet text-dim"><tr><th className="p-3 font-medium">When</th><th className="p-3 font-medium">Who</th><th className="p-3 font-medium">What</th><th className="p-3 font-medium">Film</th><th className="p-3 font-medium">Details</th></tr></thead>
          <tbody className="divide-y divide-screen/10">
            {rows.map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap p-3 tabular-nums text-dim">{a.createdAt.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                <td className="p-3">{a.email}</td>
                <td className="p-3">{AUDIT_LABEL[a.action] ?? a.action}</td>
                <td className="p-3">{a.titleId ? <Link href={`/studio/films/${a.titleId}`} className="hover:underline">{getFilm(a.titleId)?.name ?? a.titleId}</Link> : "—"}</td>
                <td className="p-3 text-dim">{describe(a.detail) ?? "—"}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="p-10 text-center text-dim">Nothing yet.</td></tr>}
          </tbody>
        </table>
      </div>
      <nav aria-label="Pages" className="mt-4 flex gap-3">
        {page > 0 && <Link className="btn btn-soft" href={`/studio/activity?page=${page - 1}`}>Newer</Link>}
        {more && <Link className="btn btn-soft" href={`/studio/activity?page=${page + 1}`}>Older</Link>}
      </nav>
    </>
  );
}
