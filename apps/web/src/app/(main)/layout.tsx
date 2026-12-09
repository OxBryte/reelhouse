import { SavedProvider } from "@/components/saved";
import { Nav } from "@/components/nav";
import Link from "next/link";
import { daysUntil, requireMember } from "@/lib/access";
import { ResendVerification } from "@/components/account-forms";
import { requireProfile } from "@/lib/session";
import { getList } from "@/lib/titles";
import { tmdbEnabled } from "@/lib/tmdb";

export default async function MainLayout({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const [{ user, access }, profile] = await Promise.all([requireMember(), requireProfile()]);
  const daysLeft = access.ok ? daysUntil(access.until) : null;
  const notice =
    access.ok && access.state === "grace" ? <>Your last payment didn’t go through. <Link href="/account/billing" className="font-semibold underline">Fix it</Link> to keep watching.</>
    : access.ok && access.state === "ending" && daysLeft != null && daysLeft <= 5 ? <>Your plan ends in {daysLeft} day{daysLeft === 1 ? "" : "s"}. <Link href="/account/billing" className="font-semibold underline">Keep it</Link></>
    : access.ok && access.state === "trial" && daysLeft != null && daysLeft <= 2 ? <>Your free trial ends in {daysLeft} day{daysLeft === 1 ? "" : "s"}, then {access.plan.name} starts.</>
    : !user.emailVerifiedAt ? <>Confirm your email so we can reach you about your account. <ResendVerification /></>
    : null;
  const saved = await getList(profile.id);
  return (
    <SavedProvider key={profile.id} initial={saved}>
    <div className="flex min-h-dvh flex-col">
      {notice && !profile.kids && <p role="status" className="fixed inset-x-4 bottom-20 z-40 mx-auto w-fit max-w-[calc(100%-2rem)] rounded-lg bg-curtain px-4 py-3 text-center text-sm shadow-2xl ring-1 ring-screen/15 md:bottom-6">{notice}</p>}
      <Nav name={profile.name} avatar={profile.avatar} kids={profile.kids} studio={user.role === "admin" && !profile.kids} />
      <div className="flex-1 pb-16">{children}</div>
      <footer className="gutter space-y-2 border-t border-curtain pb-28 pt-8 text-sm text-dim md:pb-8">
        <p>Reelhouse is a portfolio project. Every full film here is in the public domain or under a Creative Commons licence.</p>
        {tmdbEnabled && <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>}
      </footer>
      {modal}
    </div>
    </SavedProvider>
  );
}
