import type { Metadata } from "next";
import Link from "next/link";
import { Card } from "@/components/card";
import { requireProfile } from "@/lib/session";
import { getListTitles } from "@/lib/titles";

export const metadata: Metadata = { title: "My List" };

export default async function MyList() {
  const profile = await requireProfile();
  const titles = await getListTitles(profile.id, profile.kids);
  return (
    <main className="gutter space-y-8 pt-28">
      <h1 className="text-3xl font-medium sm:text-4xl">My List</h1>
      {titles.length ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-10 md:grid-cols-4 xl:grid-cols-6">{titles.map((t) => <Card key={t.id} title={t} />)}</div>
      ) : (
        <div className="space-y-5">
          <p className="text-lg text-dim">Nothing saved yet. Open any title and choose My List to keep it here.</p>
          <Link href="/films" className="btn btn-main">Browse films</Link>
        </div>
      )}
    </main>
  );
}
