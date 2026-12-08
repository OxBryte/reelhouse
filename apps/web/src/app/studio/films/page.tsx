import type { Metadata } from "next";
import { LibraryTable } from "@/components/studio/library-table";
import { PageHead } from "@/components/studio/ui";
import { getLibrary } from "@/lib/studio";

export const metadata: Metadata = { title: "Library" };

export default async function StudioLibrary() {
  const rows = await getLibrary();
  return (
    <>
      <PageHead title="Library" intro="Every film in the catalog. Converted films stream in several qualities; the rest still play from the Internet Archive." />
      <LibraryTable rows={rows} />
    </>
  );
}
