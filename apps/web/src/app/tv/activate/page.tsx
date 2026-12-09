import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TvActivate } from "@/components/tv/tv-activate";
import { getUser } from "@/lib/session";
import { siteUrl } from "@/lib/site";

export const metadata: Metadata = { title: "Sign in" };

export default async function TvActivatePage() {
  if (await getUser()) redirect("/tv/profiles");
  const url = new URL("/link", await siteUrl());
  return <TvActivate linkUrl={url.toString()} />;
}
