import type { Metadata } from "next";
import Link from "next/link";
import { AuthFrame } from "@/components/auth-form";
import { ResetForm } from "@/components/account-forms";
import { peekToken } from "@/lib/tokens";

export const metadata: Metadata = { title: "Choose a new password" };
type Props = { searchParams: Promise<{ token?: string }> };

export default async function Reset({ searchParams }: Props) {
  const { token = "" } = await searchParams;
  const valid = await peekToken(token, "reset");
  return (
    <AuthFrame title={valid ? "Choose a new password" : "This link has expired"}>
      {valid ? <ResetForm token={token} /> : (
        <div className="space-y-5">
          <p className="text-dim">Reset links work for one hour and only once. Ask for a fresh one.</p>
          <Link href="/forgot" className="btn btn-main w-full">Send a new link</Link>
        </div>
      )}
    </AuthFrame>
  );
}
