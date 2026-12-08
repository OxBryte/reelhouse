"use client";
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";

/** Carries the email to sign-up through session storage, so it never sits in a web address. */
export function GetStarted() {
  const router = useRouter();
  return (
    <form className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 sm:flex-row" onSubmit={(e) => {
      e.preventDefault();
      const email = String(new FormData(e.currentTarget).get("email"));
      try { sessionStorage.setItem("rh_email", email); } catch {}
      router.push("/signup");
    }}>
      <input name="email" type="email" required autoComplete="email" aria-label="Email address" placeholder="Email address" className="field !min-h-14 placeholder:text-dim" />
      <button className="btn btn-main !min-h-14 shrink-0 !px-6 text-xl font-bold">Get Started <ChevronRight size={26} /></button>
    </form>
  );
}
