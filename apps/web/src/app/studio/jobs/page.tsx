import type { Metadata } from "next";
import { LiveJobs } from "@/components/studio/live-jobs";
import { PageHead } from "@/components/studio/ui";
import { getJobs, getWorkers } from "@/lib/studio";

export const metadata: Metadata = { title: "Conversions" };

export default async function StudioJobs() {
  const [jobs, workers] = await Promise.all([getJobs("all"), getWorkers()]);
  return (
    <>
      <PageHead title="Conversions" intro="Films being turned into adaptive streams. This page updates on its own." />
      <LiveJobs initial={{ jobs, workers }} filter="all" />
    </>
  );
}
