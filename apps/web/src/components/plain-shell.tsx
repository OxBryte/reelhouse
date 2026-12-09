import Link from "next/link";
import { signOut } from "@/lib/actions";
import { Logo } from "./logo";

/** A quiet page frame for plans, billing and account pages, outside the catalogue. */
export function PlainShell({ children, right, narrow = false }: { children: React.ReactNode; right?: React.ReactNode; narrow?: boolean }) {
  return (
    <div className="min-h-dvh">
      <header className="gutter flex h-20 items-center justify-between border-b border-screen/10">
        <Link href="/browse"><Logo className="text-3xl sm:text-4xl" /></Link>
        {right}
      </header>
      <main className={`gutter mx-auto py-10 ${narrow ? "max-w-xl" : "max-w-5xl"}`}>{children}</main>
    </div>
  );
}

export function SignOutLink() {
  return (
    <form action={signOut}>
      <button className="font-semibold text-dim hover:text-screen hover:underline">Sign out</button>
    </form>
  );
}
