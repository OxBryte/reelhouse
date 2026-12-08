import type { Metadata } from "next";
import { asc, eq } from "drizzle-orm";
import { ProfilePicker } from "@/components/profile-picker";
import { db } from "@/db";
import { profiles } from "@reelhouse/db/schema";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "Who’s watching?" };

export default async function Profiles() {
  const user = await requireUser();
  const all = await db.select({ id: profiles.id, name: profiles.name, avatar: profiles.avatar, kids: profiles.kids })
    .from(profiles).where(eq(profiles.userId, user.id)).orderBy(asc(profiles.createdAt));
  return <ProfilePicker profiles={all} />;
}
