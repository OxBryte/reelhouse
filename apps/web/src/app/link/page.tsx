import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LinkTvForm } from "@/components/tv/link-tv-form";
import { getUser } from "@/lib/session";

export const metadata: Metadata = { title: "Sign in on a TV" };

type Props = { searchParams: Promise<{ code?: string }> };

/** Where people type the code their TV shows. */
export default async function LinkTv({ searchParams }: Props) {
  const [user, { code }] = await Promise.all([getUser(), searchParams]);
  return (
    <main className="gutter mx-auto flex min-h-dvh max-w-md flex-col justify-center py-10">
      <Logo className="mb-10 h-7 w-auto" />
      <h1 className="text-3xl font-bold">Sign in on a TV</h1>
      {user ? (
        <>
          <p className="mt-3 text-dim">Type the code shown on your TV. It will sign in as <strong className="text-screen">{user.email}</strong>.</p>
          <LinkTvForm initial={code ?? ""} />
          <p className="mt-6 text-sm text-dim">Only enter a code from a TV you can see. Anyone who gets you to type their code can watch on your account. You can sign devices out from Account.</p>
        </>
      ) : (
        <>
          <p className="mt-3 text-dim">Sign in on this device first, then come back to this page to enter the code.</p>
          <Link href="/login" className="mt-6 rounded bg-bulb px-5 py-3 text-center font-semibold">Sign in</Link>
        </>
      )}
    </main>
  );
}
