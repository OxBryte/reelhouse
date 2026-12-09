import type { Metadata } from "next";
import { AuthFrame } from "@/components/auth-form";
import { ForgotForm } from "@/components/account-forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function Forgot() {
  return (
    <AuthFrame title="Reset your password">
      <p className="-mt-4 mb-6 text-dim">Enter your email and we’ll send you a link to choose a new password.</p>
      <ForgotForm />
    </AuthFrame>
  );
}
