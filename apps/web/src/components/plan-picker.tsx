"use client";
import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { money, PLANS, TRIAL_DAYS, type PlanId } from "@reelhouse/core/plans";
import { choosePlan, type BillingResult } from "@/lib/billing-actions";

const ROWS: { label: string; value: (p: (typeof PLANS)[number]) => string }[] = [
  { label: "Monthly price", value: (p) => money(p.price) },
  { label: "Picture", value: (p) => (p.maxHeight >= 720 ? "HD 720p" : "540p") },
  { label: "Screens at once", value: (p) => String(p.screens) },
  { label: "Profiles", value: (p) => String(p.profiles) },
];

export function PlanPicker({ current, trial, running }: { current: PlanId | null; trial: boolean; running: boolean }) {
  const [picked, setPicked] = useState<PlanId>(current ?? "standard");
  const [pending, start] = useTransition();
  const [result, setResult] = useState<BillingResult | null>(null);
  const plan = PLANS.find((p) => p.id === picked)!;
  const same = running && picked === current;

  return (
    <div>
      <div role="radiogroup" aria-label="Plans" className="grid gap-3 sm:grid-cols-3">
        {PLANS.map((p) => {
          const on = picked === p.id;
          return (
            <button key={p.id} role="radio" aria-checked={on} onClick={() => { setPicked(p.id); setResult(null); }}
              className={`relative rounded-xl p-5 text-left transition ring-2 ${on ? "bg-gradient-to-br from-bulb to-[#8a0a10] ring-screen" : "bg-velvet ring-screen/10 hover:ring-screen/30"}`}>
              {on && <Check size={22} className="absolute right-4 top-4" aria-hidden />}
              <p className="text-xl font-extrabold">{p.name}</p>
              <p className="mt-1 text-sm opacity-80">{p.blurb}</p>
              <p className="mt-4 text-2xl font-bold">{money(p.price)}<span className="text-sm font-normal opacity-80"> / month</span></p>
              {current === p.id && running && <p className="mt-2 text-xs font-semibold uppercase tracking-wider">Your plan</p>}
            </button>
          );
        })}
      </div>

      <table className="mt-6 w-full text-left">
        <caption className="sr-only">What each plan includes</caption>
        <thead><tr><th className="sr-only">Feature</th>{PLANS.map((p) => <th key={p.id} className={`pb-2 text-center text-sm ${p.id === picked ? "text-screen" : "text-dim"}`}>{p.name}</th>)}</tr></thead>
        <tbody className="divide-y divide-screen/10">
          {ROWS.map((r) => (
            <tr key={r.label}>
              <th scope="row" className="py-3 pr-4 font-medium text-dim">{r.label}</th>
              {PLANS.map((p) => <td key={p.id} className={`py-3 text-center font-semibold ${p.id === picked ? "text-screen" : "text-dim"}`}>{r.value(p)}</td>)}
            </tr>
          ))}
          <tr><th scope="row" className="py-3 pr-4 font-medium text-dim">Showtime planner</th>{PLANS.map((p) => <td key={p.id} className="py-3 text-center">✓</td>)}</tr>
        </tbody>
      </table>

      <div className="mt-8 space-y-3">
        <button className="btn btn-main w-full !min-h-14 text-lg sm:w-auto sm:px-12" disabled={pending || same}
          onClick={() => start(async () => setResult(await choosePlan(picked)))}>
          {pending ? "One moment…" : same ? `You're on ${plan.name}` : running ? `Switch to ${plan.name}` : trial ? `Start ${TRIAL_DAYS}-day free trial` : `Continue with ${plan.name}`}
        </button>
        <p className="text-sm text-dim">
          {running ? "Upgrades start now and you pay the difference for the rest of the month. Downgrades start now and your next bill is lower."
            : trial ? `Free for ${TRIAL_DAYS} days, then ${money(plan.price)} a month. Cancel before the trial ends and you pay nothing.`
            : `${money(plan.price)} a month. Cancel any time; you keep watching until the month you paid for ends.`}
        </p>
        <p role="status" className={result?.error ? "text-alarm" : "text-screen"}>{result?.error ?? result?.ok}</p>
      </div>
    </div>
  );
}
