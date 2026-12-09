import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/components/auth-form";
import { ConfirmEmail } from "@/components/account-forms";
import { peekToken } from "@/lib/tokens";

export const metadata: Metadata = { title: "Confirm your email" };
type Props = { searchParams: Promise<{ token?: string; kind?: string; done?: string }> };

export default async function Verify({ searchParams }: Props) {
  const { token = "", kind: k, done } = await searchParams;
  if (done) {
    return (
      <AuthFrame title={done === "email" ? "Email changed" : "Email confirmed"}>
        <div className="space-y-5">
          <p className="text-dim">{done === "email" ? "Your account now uses your new email. Use it next time you sign in." : "Thanks. We’ll use this address for anything about your plan and account."}</p>
          <Link href="/browse" className="btn btn-main w-full">Go to Reelhouse</Link>
        </div>
      </AuthFrame>
    );
  }
  const kind = k === "email" ? "email" : "verify";
  const row = await peekToken(token, kind);
  return (
    <AuthFrame title={!row ? "This link has expired" : kind === "email" ? "Use your new email?" : "Confirm your email"}>
      {!row ? (
        <div className="space-y-5">
          <p className="text-dim">The link is old or was already used. If you’re signed in, you can ask for a new one from your account page.</p>
          <Link href="/account" className="btn btn-main w-full">Go to my account</Link>
        </div>
      ) : (
        <div className="space-y-5">
          <p className="text-dim">{kind === "email" ? <>Your account will switch to <span className="text-screen">{row.data?.email}</span>.</> : "One click and you’re done."}</p>
          <ConfirmEmail token={token} kind={kind} label={kind === "email" ? "Switch email" : "Confirm email"} />
        </div>
      )}
    </AuthFrame>
  );
}
