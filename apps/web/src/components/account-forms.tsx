"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { changeEmail, changePassword, confirmEmail, deleteAccount, requestReset, resendVerification, resetPassword, signOutDevice, signOutOthers, type AccountState } from "@/lib/account-actions";

function Status({ state }: { state: AccountState | null }) {
  if (!state?.ok && !state?.error) return null;
  return <p role={state.error ? "alert" : "status"} className={state.error ? "text-alarm" : "text-emerald-300"}>{state.error ?? state.ok}</p>;
}

const Field = ({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="block space-y-2"><span className="font-medium">{label}</span><input className="field" {...props} /></label>
);

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, {});
  return (
    <form action={action} className="space-y-5">
      <Field label="Email" name="email" type="email" autoComplete="email" required />
      <Status state={state} />
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Sending…" : "Email me a reset link"}</button>
      <p className="text-dim">Remembered it? <Link href="/login" className="font-semibold text-screen underline underline-offset-4">Sign in</Link></p>
    </form>
  );
}

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPassword.bind(null, token), {});
  return (
    <form action={action} className="space-y-5">
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <Field label="Type it again" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      <Status state={state} />
      <button className="btn btn-main w-full" disabled={pending}>{pending ? "Saving…" : "Save and sign in"}</button>
      <p className="text-sm text-dim">Every device signed in to this account will be signed out.</p>
    </form>
  );
}

export function ConfirmEmail({ token, kind, label }: { token: string; kind: "verify" | "email"; label: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<AccountState | null>(null);
  if (state?.ok) return <div className="space-y-5"><Status state={state} /><Link href="/browse" className="btn btn-main">Go to Reelhouse</Link></div>;
  return (
    <div className="space-y-4">
      <button className="btn btn-main" disabled={pending} onClick={() => start(async () => setState(await confirmEmail(token, kind)))}>{pending ? "Confirming…" : label}</button>
      <Status state={state} />
    </div>
  );
}

export function ResendVerification() {
  const [pending, start] = useTransition();
  const [state, setState] = useState<AccountState | null>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-3">
      <button className="font-semibold underline underline-offset-4" disabled={pending} onClick={() => start(async () => setState(await resendVerification()))}>{pending ? "Sending…" : "Send it again"}</button>
      {state && <span className={state.error ? "text-alarm" : "text-dim"}>{state.error ?? state.ok}</span>}
    </span>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState(changePassword, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
      <Field label="New password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      <div className="space-y-3 sm:col-span-2">
        <Status state={state} />
        <button className="btn btn-soft" disabled={pending}>{pending ? "Saving…" : "Change password"}</button>
      </div>
    </form>
  );
}

export function EmailForm({ current }: { current: string }) {
  const [state, action, pending] = useActionState(changeEmail, {});
  return (
    <form action={action} className="grid gap-4 sm:grid-cols-2">
      <Field label="New email" name="email" type="email" autoComplete="email" placeholder={current} required />
      <Field label="Password" name="current" type="password" autoComplete="current-password" required />
      <div className="space-y-3 sm:col-span-2">
        <Status state={state} />
        <button className="btn btn-soft" disabled={pending}>{pending ? "Sending…" : "Change email"}</button>
      </div>
    </form>
  );
}

export type Device = { id: string; label: string; detail: string; current: boolean };

export function Devices({ devices }: { devices: Device[] }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<AccountState | null>(null);
  return (
    <div className="space-y-4">
      <ul className="divide-y divide-screen/10 rounded-md ring-1 ring-screen/10">
        {devices.map((d) => (
          <li key={d.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium">{d.label}{d.current && <span className="ml-2 rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">This device</span>}</p>
              <p className="text-sm text-dim">{d.detail}</p>
            </div>
            {!d.current && <button className="btn btn-soft !min-h-9 text-sm" disabled={pending} onClick={() => start(async () => setState(await signOutDevice(d.id)))}>Sign out</button>}
          </li>
        ))}
      </ul>
      {devices.length > 1 && <button className="btn btn-soft" disabled={pending} onClick={() => start(async () => setState(await signOutOthers()))}>Sign out all other devices</button>}
      <Status state={state} />
    </div>
  );
}

export function DeleteAccount({ email }: { email: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(deleteAccount, {});
  if (!open) return <button className="btn btn-line" onClick={() => setOpen(true)}>Delete my account</button>;
  return (
    <form action={action} className="space-y-4 rounded-md border border-bulb/50 p-4">
      <p>This deletes every profile, list and watch history, and cancels your plan straight away with no refund for the rest of the month. It can’t be undone.</p>
      <Field label={`Type ${email} to confirm`} name="confirm" type="email" autoComplete="off" required />
      <Field label="Password" name="current" type="password" autoComplete="current-password" required />
      <Status state={state} />
      <div className="flex gap-3"><button className="btn btn-main" disabled={pending}>{pending ? "Deleting…" : "Delete forever"}</button><button type="button" className="btn btn-soft" onClick={() => setOpen(false)}>Keep my account</button></div>
    </form>
  );
}
