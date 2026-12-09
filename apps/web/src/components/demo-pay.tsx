"use client";
import { Lock } from "lucide-react";
import { useState, useTransition } from "react";
import { payDemo } from "@/lib/billing-actions";

export function DemoPay({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="mt-6">
      <button className="btn btn-main !min-h-14 w-full text-lg" disabled={pending} onClick={() => start(async () => { const r = await payDemo(id); if (r?.error) setError(r.error); })}>
        <Lock size={18} /> {pending ? "Processing…" : label}
      </button>
      {error && <p role="alert" className="mt-3 text-alarm">{error}</p>}
    </div>
  );
}
