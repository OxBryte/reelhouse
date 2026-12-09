"use client";
import { useState, useTransition } from "react";
import { cancelPlan, openPortal, resumePlan, simulateBilling, type BillingResult } from "@/lib/billing-actions";

export function BillingControls({ canCancel, canResume, portal, demo, pastDue }: { canCancel: boolean; canResume: boolean; portal: boolean; demo: boolean; pastDue: boolean }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<BillingResult | null>(null);
  const [confirming, setConfirming] = useState(false);
  const run = (fn: () => Promise<BillingResult>) => start(async () => { setResult(await fn()); setConfirming(false); });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        {canResume && <button className="btn btn-main" disabled={pending} onClick={() => run(resumePlan)}>Keep my plan</button>}
        {canCancel && !confirming && <button className="btn btn-line" disabled={pending} onClick={() => setConfirming(true)}>Cancel plan</button>}
        {portal && <button className="btn btn-soft" disabled={pending} onClick={() => run(openPortal)}>Payment method and receipts</button>}
      </div>
      {confirming && (
        <div className="space-y-3 rounded-md border border-screen/20 p-4">
          <p>You’ll keep watching until the end of the period you’ve paid for, and won’t be charged again. You can restart any time before then.</p>
          <div className="flex gap-3"><button className="btn btn-main" disabled={pending} onClick={() => run(cancelPlan)}>{pending ? "Cancelling…" : "Yes, cancel"}</button><button className="btn btn-soft" onClick={() => setConfirming(false)}>Never mind</button></div>
        </div>
      )}
      {demo && (
        <div className="rounded-md border border-dashed border-amber-400/50 p-4">
          <p className="font-semibold text-amber-200">Test the billing cycle</p>
          <p className="mt-1 text-sm text-dim">Demo payments only. These jump to the next renewal so you can see what viewers would.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-soft !min-h-9 text-sm" disabled={pending} onClick={() => run(() => simulateBilling("renew"))}>Renew now</button>
            <button className="btn btn-soft !min-h-9 text-sm" disabled={pending} onClick={() => run(() => simulateBilling("fail"))}>Renew with a declined card</button>
            {pastDue && <button className="btn btn-soft !min-h-9 text-sm" disabled={pending} onClick={() => run(() => simulateBilling("recover"))}>Retry payment</button>}
          </div>
        </div>
      )}
      {result && <p role="status" className={result.error ? "text-alarm" : "text-emerald-300"}>{result.error ?? result.ok}</p>}
    </div>
  );
}
