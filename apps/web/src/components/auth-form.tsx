"use client";
import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { Still } from "./still";
import { signIn, signUp } from "@/lib/actions";
import { Logo } from "./logo";

const ART = ["sintel", "nosferatu", "big-buck-bunny", "the-general", "sprite-fright", "metropolis", "spring", "charge", "cosmos-laundromat", "caminandes-llamigos", "tears-of-steel"];

/** The film-wall background and card shared by every sign-in style page. */
export function AuthFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="gutter relative flex min-h-dvh flex-col overflow-hidden">
      <div aria-hidden className="absolute -inset-24 -z-20 hidden rotate-[-8deg] grid-cols-5 content-center gap-2 sm:grid">
        {Array.from({ length: 30 }, (_, i) => <div key={i} className="relative aspect-video overflow-hidden rounded"><Still title={{ backdrop: `/stills/${ART[i % ART.length]}.jpg` }} sizes="260px" /></div>)}
      </div>
      <div className="absolute inset-0 -z-10 bg-black sm:bg-black/65" />
      <div className="flex h-24 items-center"><Link href="/"><Logo className="text-4xl sm:text-5xl" /></Link></div>
      <div className="m-auto w-full max-w-[450px] rounded bg-black/75 py-12 sm:mb-24 sm:px-16">
        <h1 className="mb-8 text-3xl font-bold">{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isNew = mode === "signup";
  const [state, action, pending] = useActionState(isNew ? signUp : signIn, {});
  const email = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try {
      const typed = sessionStorage.getItem("rh_email");
      if (isNew && typed && email.current && !email.current.value) email.current.value = typed;
    } catch {}
  }, [isNew]);
  return (
    <AuthFrame title={isNew ? "Create your account" : "Welcome back"}>
        <form action={action} className="space-y-5">
          <label className="block space-y-2"><span className="font-medium">Email</span>
            <input ref={email} name="email" type="email" autoComplete="email" required defaultValue={state.email} className="field" /></label>
          <label className="block space-y-2"><span className="font-medium">Password</span>
            <input name="password" type="password" autoComplete={isNew ? "new-password" : "current-password"} minLength={isNew ? 8 : undefined} required className="field" />
            {isNew && <span className="block text-sm text-dim">At least 8 characters</span>}</label>
          {state.error && <p role="alert" className="text-alarm">{state.error}</p>}
          <button className="btn btn-main w-full disabled:opacity-60" disabled={pending}>{isNew ? "Create account" : "Sign in"}</button>
          {!isNew && <p className="text-center"><Link href="/forgot" className="text-dim hover:text-screen hover:underline">Forgot your password?</Link></p>}
          {!isNew && <p className="text-center"><Link href="/tv/activate" className="text-dim hover:text-screen hover:underline">On a TV? Sign in with a code instead</Link></p>}
        </form>
        <p className="mt-6 text-dim">{isNew ? "Already have an account? " : "New to Reelhouse? "}
          <Link className="font-semibold text-screen underline underline-offset-4" href={isNew ? "/login" : "/signup"}>{isNew ? "Sign in" : "Create an account"}</Link></p>
    </AuthFrame>
  );
}
