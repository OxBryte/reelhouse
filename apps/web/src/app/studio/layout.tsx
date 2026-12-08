import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";
import { StudioNav } from "@/components/studio/studio-nav";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: { default: "Studio", template: "%s · Studio · Reelhouse" }, robots: { index: false } };

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="border-b border-screen/10 bg-black/40 p-4 lg:sticky lg:top-0 lg:h-dvh lg:border-b-0 lg:border-r">
        <div className="mb-4 flex items-center justify-between gap-3 lg:mb-8 lg:block">
          <Link href="/studio" className="flex items-baseline gap-2">
            <Logo className="text-3xl" /><span className="text-sm font-semibold uppercase tracking-[0.2em] text-dim">Studio</span>
          </Link>
          <Link href="/browse" className="flex items-center gap-2 text-sm text-dim hover:text-screen lg:hidden"><ArrowLeft size={16} /> Back to site</Link>
        </div>
        <StudioNav />
        <div className="mt-8 hidden space-y-3 text-sm text-dim lg:block">
          <p className="truncate" title={user.email}>Signed in as <span className="text-screen">{user.email}</span></p>
          <Link href="/browse" className="flex items-center gap-2 hover:text-screen"><ArrowLeft size={16} /> Back to Reelhouse</Link>
        </div>
      </aside>
      <main className="min-w-0 p-4 sm:p-8">{children}</main>
    </div>
  );
}
