import type { Metadata } from "next";
import { TitleView } from "@/components/title-view";
import { getProfile } from "@/lib/session";
import { getDetail } from "@/lib/titles";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const profile = await getProfile();
  const title = profile && (await getDetail((await params).id, profile.kids));
  return { title: title ? title.name : "Title" };
}

export default async function TitlePage({ params }: Props) {
  return <main className="mx-auto max-w-5xl overflow-hidden bg-velvet sm:my-24 sm:rounded-lg pt-16 sm:pt-0"><TitleView id={(await params).id} /></main>;
}
