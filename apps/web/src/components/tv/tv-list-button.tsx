"use client";
import { useState, useTransition } from "react";
import { Check, Plus } from "lucide-react";
import { setInList } from "@/lib/actions";

export function TvListButton({ id, initial }: { id: string; initial: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [, start] = useTransition();
  return (
    <button
      data-tv className="tv-button" aria-pressed={saved}
      onClick={() => {
        const next = !saved;
        setSaved(next);
        start(async () => { try { await setInList(id, next); } catch { setSaved(!next); } });
      }}
    >
      {saved ? <Check className="size-[1.5vw]" /> : <Plus className="size-[1.5vw]" />} {saved ? "In My List" : "My List"}
    </button>
  );
}
