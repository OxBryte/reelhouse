"use client";
import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

export function SearchBox({ initial }: { initial: string }) {
  const [q, setQ] = useState(initial);
  const last = useRef(initial);
  const router = useRouter();
  useEffect(() => {
    const t = setTimeout(() => {
      const next = q.trim();
      if (next === last.current) return;
      last.current = next;
      router.replace(next ? `/search?q=${encodeURIComponent(next)}` : "/search", { scroll: false });
    }, 250);
    return () => clearTimeout(t);
  }, [q, router]);
  return (
    <label className="relative block max-w-2xl">
      <span className="sr-only">Search titles, people and genres</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-dim" size={22} />
      <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Titles, people, genres" className="field !min-h-14 !bg-velvet !pl-12 !text-lg" />
    </label>
  );
}
