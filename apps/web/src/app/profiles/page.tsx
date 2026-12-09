import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { ProfilePicker } from "@/components/profile-picker";
import { db } from "@/db";
import { profiles } from "@reelhouse/db/schema";
import { requireMember } from "@/lib/access";

export const metadata: Metadata = { title: "Who’s watching?" };

type Props = { searchParams: Promise<{ locked?: string; welcome?: string }> };

export default async function Profiles({ searchParams }: Props) {
  const [{ user, access }, { locked, welcome }] = await Promise.all([requireMember(), searchParams]);
  const all = await db.select({ id: profiles.id, name: profiles.name, avatar: profiles.avatar, kids: profiles.kids })
    .from(profiles).where(eq(profiles.userId, user.id)).orderBy(asc(profiles.createdAt));
  const notice = locked
    ? `Your plan includes ${access.ok ? access.plan.profiles : locked} profiles, so the newest ones are paused. Upgrade to use them again, or delete one.`
    : welcome ? "You’re in. Make a profile for each person who watches." : null;
  return (
    <>
      {notice && <p role="status" className="gutter relative z-50 bg-curtain py-3 text-center">{notice}{locked && <> <a href="/plans" className="font-semibold underline">See plans</a></>}</p>}
      <ProfilePicker profiles={all} limit={access.ok ? access.plan.profiles : 0} />
    </>
  );
}
