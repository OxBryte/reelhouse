"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

type Code = { code: string; expiresAt: string };
const POLL_MS = 3000;

/** Shows a code to type on a phone, and checks in until someone approves it. */
export function TvActivate({ linkUrl }: { linkUrl: string }) {
  const router = useRouter();
  const [code, setCode] = useState<Code | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  // Get a code, and a fresh one whenever the last runs out.
  useEffect(() => {
    let live = true;
    fetch("/api/tv/link", { method: "POST" })
      .then(async (r) => {
        const body = await r.json();
        if (!live) return;
        if (r.ok) { setCode(body); setError(null); } else setError(body.error ?? "Couldn’t get a code.");
      })
      .catch(() => live && setError("Can’t reach Reelhouse. Check the TV’s internet connection."));
    return () => { live = false; };
  }, [round]);

  useEffect(() => {
    if (!code) return;
    const timer = setInterval(async () => {
      try {
        const { status } = await (await fetch("/api/tv/link", { cache: "no-store" })).json();
        if (status === "approved") { clearInterval(timer); router.replace("/tv/profiles"); router.refresh(); }
        else if (status === "expired") { clearInterval(timer); setCode(null); setRound((n) => n + 1); }
      } catch { /* Try again next time. */ }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [code, router]);

  const shown = code ? `${code.code.slice(0, 4)}-${code.code.slice(4)}` : "····-····";
  const host = linkUrl.replace(/^https?:\/\//, "");
  return (
    <main className="tv-screen grid min-h-dvh place-items-center p-[6vw] text-center">
      <div>
        <p className="font-mark text-[2.6vw] tracking-wide text-bulb">REELHOUSE</p>
        <h1 className="mt-[2vw] text-[2.6vw] font-semibold">Sign in with your phone</h1>
        <ol className="mx-auto mt-[2vw] max-w-[50vw] space-y-[0.6vw] text-left text-[1.5vw] text-white/80">
          <li>1. On your phone or computer, go to <strong className="text-white">{host}</strong></li>
          <li>2. Sign in if you need to, then enter this code:</li>
        </ol>
        <p aria-label="Your code" aria-live="polite" className="mt-[2vw] font-mono text-[6vw] font-bold tracking-[0.15em]">{shown}</p>
        {error
          ? <p role="alert" className="mt-[1.5vw] text-[1.3vw] text-alarm">{error}</p>
          : <p className="mt-[1.5vw] text-[1.2vw] text-white/50">This screen moves on by itself once you’re in. The code changes every 10 minutes.</p>}
      </div>
    </main>
  );
}
