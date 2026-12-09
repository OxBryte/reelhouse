import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { profiles } from "@reelhouse/db/schema";
import { Avatar } from "@/components/avatar";
import { TvScreen } from "@/components/tv/tv-screen";
import { db } from "@/db";
import { chooseProfile, signOut } from "@/lib/actions";
import { getAccess } from "@/lib/billing";
import { getUser } from "@/lib/session";

export const metadata: Metadata = { title: "Who’s watching?" };

type Props = { searchParams: Promise<{ locked?: string }> };

export default async function TvProfiles({ searchParams }: Props) {
  const user = await getUser();
  if (!user) redirect("/tv/activate");
  const [access, { locked }] = await Promise.all([getAccess(user), searchParams]);
  const all = await db.select({ id: profiles.id, name: profiles.name, avatar: profiles.avatar, kids: profiles.kids })
    .from(profiles).where(eq(profiles.userId, user.id)).orderBy(asc(profiles.createdAt));
  const limit = access.ok ? access.plan.profiles : 0;
  return (
    <TvScreen back="/tv" className="grid min-h-dvh place-items-center text-center">
      <main>
        <h1 className="font-mark text-[4vw] tracking-wide">Who’s watching?</h1>
        {locked && <p role="status" className="mt-[1vw] text-[1.3vw] text-white/70">Your plan includes {limit} profiles, so the newest are paused.</p>}
        {!access.ok && <p role="status" className="mt-[1vw] text-[1.3vw] text-white/70">There’s no plan on this account yet. Choose one on your phone or computer.</p>}
        {all.length === 0 && access.ok && <p className="mt-[1vw] text-[1.3vw] text-white/70">Add a profile on your phone or computer first.</p>}
        <ul className="mt-[3vw] flex justify-center gap-[2.5vw]" data-tv-group="profiles">
          {all.map((p, i) => {
            const paused = i >= limit;
            return (
              <li key={p.id}>
                <form action={chooseProfile.bind(null, p.id, true)}>
                  <button data-tv data-tv-autofocus={i === 0 || undefined} disabled={!access.ok} className="tv-profile group flex w-[11vw] flex-col items-center gap-[0.8vw] text-[1.4vw] text-white/70 focus:text-white">
                    <Avatar index={p.avatar} className={`w-full rounded-md ring-white transition group-focus:ring-[0.3vw] ${paused ? "opacity-40" : ""}`} />
                    <span>{p.name}{p.kids && " (Kids)"}</span>
                    {paused && <span className="text-[1vw]" aria-label="Paused on your plan">Paused</span>}
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
        <form action={signOut.bind(null, true)} className="mt-[4vw]">
          <button data-tv className="tv-pill text-[1.1vw]">Sign out of this TV</button>
        </form>
      </main>
    </TvScreen>
  );
}
