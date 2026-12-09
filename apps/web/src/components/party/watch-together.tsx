"use client";
import { Users } from "lucide-react";
import { useState, useTransition } from "react";
import { createParty } from "@/lib/party-actions";

/** Starts a watch party for this film and takes the host into it. */
export function WatchTogether({ id }: { id: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <button className="btn btn-soft" disabled={pending} onClick={() => start(async () => { const r = await createParty(id); if (r?.error) setError(r.error); })}>
        <Users size={20} /> {pending ? "Starting…" : "Watch together"}
      </button>
      {error && <span role="alert" className="text-sm text-alarm">{error}</span>}
    </>
  );
}
