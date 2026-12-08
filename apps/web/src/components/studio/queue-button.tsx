"use client";
import { useState, useTransition } from "react";
import { queueFilms } from "@/lib/studio-actions";

/** One-click conversion, with the result read out where the button was pressed. */
export function QueueButton({ ids, children, className = "btn btn-main" }: { ids: string[]; children: React.ReactNode; className?: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ ok?: string; error?: string } | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button className={className} disabled={pending || !ids.length} onClick={() => start(async () => setMessage(await queueFilms(ids)))}>
        {pending ? "Queuing…" : children}
      </button>
      <span role="status" className={`text-sm ${message?.error ? "text-alarm" : "text-dim"}`}>{message?.error ?? message?.ok}</span>
    </span>
  );
}
