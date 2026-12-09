import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { filmsFor } from "@reelhouse/core/catalog";
import { TvSearch } from "@/components/tv/tv-search";
import { requireTvViewer, tvItem } from "@/lib/tv";

export const metadata: Metadata = { title: "Search" };

export default async function TvSearchPage() {
  const { profile, access } = await requireTvViewer();
  if (!access.ok) redirect("/tv");
  return <TvSearch films={filmsFor(profile.kids).map((f) => tvItem(f))} />;
}
