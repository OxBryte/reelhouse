"use client";
import { useActionState } from "react";
import { approveTv, type LinkState } from "@/lib/tv-actions";

export function LinkTvForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState<LinkState, FormData>(approveTv, {});
  if (state.done) return <p role="status" className="mt-6 rounded bg-curtain p-4 font-semibold">Done. Your TV is signing in now.</p>;
  return (
    <form action={action} className="mt-6 flex flex-col gap-3">
      <label htmlFor="tv-code" className="font-semibold">Code</label>
      <input
        id="tv-code" name="code" defaultValue={initial} required autoComplete="one-time-code" autoCapitalize="characters" spellCheck={false}
        placeholder="ABCD-EFGH" maxLength={9}
        className="rounded border border-white/30 bg-velvet px-4 py-3 font-mono text-2xl uppercase tracking-widest"
        aria-invalid={Boolean(state.error)} aria-describedby={state.error ? "tv-code-error" : undefined}
      />
      {state.error && <p id="tv-code-error" role="alert" className="text-alarm">{state.error}</p>}
      <button disabled={pending} className="rounded bg-bulb px-5 py-3 font-semibold disabled:opacity-60">{pending ? "Checking…" : "Sign in the TV"}</button>
    </form>
  );
}
