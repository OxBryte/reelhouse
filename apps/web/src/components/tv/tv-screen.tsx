"use client";
import { useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { useTvNavigation } from "./use-tv-nav";

/** A full-screen TV page: arrows move focus, Back goes to `back` (or nowhere). */
export function TvScreen({ back, className = "", children }: { back?: string; className?: string; children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const onBack = useCallback(() => { if (back) router.push(back); }, [back, router]);
  useTvNavigation(root, onBack);
  return <div ref={root} className={`tv-screen ${className}`}>{children}</div>;
}
