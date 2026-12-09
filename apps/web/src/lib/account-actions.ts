"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { sessions, users } from "@reelhouse/db/schema";
import { db } from "@/db";
import { sendEmailChange, sendNotice, sendReset, sendVerification } from "./account-mail";
import { cancelForDeletion } from "./billing";
import { blockedFor, recordAttempt } from "./rate-limit";
import { endOtherSessions, endSession, hashPassword, requireUser, startSession, verifyPassword } from "./session";
import { clientIp } from "./site";
import { consumeToken } from "./tokens";

export type AccountState = { ok?: string; error?: string };

const password = z.string().min(8, "Use at least 8 characters for your password.").max(200, "That password is too long.");
const email = z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address."));

/** Same answer whether or not the email has an account, so the form can't be used to check. */
export async function requestReset(_: AccountState, form: FormData): Promise<AccountState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const keys = [`reset:${parsed.data}`, `reset-ip:${await clientIp()}`];
  if (await blockedFor([{ key: keys[0], max: 3 }, { key: keys[1], max: 10 }], 60)) {
    return { ok: "If that email has an account, a reset link is on its way. Check your inbox." };
  }
  await recordAttempt(keys, false);
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, parsed.data));
  if (user) await sendReset(user.id, parsed.data);
  return { ok: "If that email has an account, a reset link is on its way. Check your inbox." };
}

export async function resetPassword(token: string, _: AccountState, form: FormData): Promise<AccountState> {
  const parsed = password.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (form.get("password") !== form.get("confirm")) return { error: "The two passwords don't match." };
  const used = await consumeToken(token, "reset");
  if (!used) return { error: "This link has expired or was already used. Ask for a new one." };
  // A reset proves the person reads this inbox, so it confirms the email too.
  const [user] = await db.update(users).set({ passwordHash: await hashPassword(parsed.data), emailVerifiedAt: new Date() })
    .where(eq(users.id, used.userId)).returning({ id: users.id, email: users.email });
  await endOtherSessions(user.id, null);
  await startSession(user.id);
  await sendNotice(user.email, "password-changed", "Your Reelhouse password was changed", "Your password was changed",
    ["Your password was just reset, and every device was signed out.", "If this wasn't you, reset it again straight away."], { label: "Reset password", path: "/forgot" });
  redirect("/profiles");
}

/** Confirms an email, or switches to a new one. Done with a button press, so link scanners can't do it. */
export async function confirmEmail(token: string, kind: "verify" | "email"): Promise<AccountState> {
  const used = await consumeToken(token, kind);
  if (!used) return { error: "This link has expired or was already used." };
  if (kind === "email") {
    const next = used.data?.email;
    if (!next) return { error: "This link is broken." };
    const [old] = await db.select({ email: users.email }).from(users).where(eq(users.id, used.userId));
    const [taken] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, next), ne(users.id, used.userId)));
    if (taken) return { error: "Another account already uses that email." };
    await db.update(users).set({ email: next, emailVerifiedAt: new Date() }).where(eq(users.id, used.userId));
    if (old) await sendNotice(old.email, "email-changed", "Your Reelhouse email was changed", "Your email was changed",
      [`Your account now uses ${next}. This address won't get Reelhouse emails any more.`, "If you didn't do this, reset your password straight away."], { label: "Reset password", path: "/forgot" });
    revalidatePath("/", "layout");
    // Off the token's page, which would otherwise re-render as "expired" now that it's used.
    redirect("/verify?done=email");
  }
  await db.update(users).set({ emailVerifiedAt: new Date() }).where(eq(users.id, used.userId));
  revalidatePath("/", "layout");
  redirect("/verify?done=verify");
}

export async function resendVerification(): Promise<AccountState> {
  const user = await requireUser();
  if (user.emailVerifiedAt) return { ok: "Your email is already confirmed." };
  if (await blockedFor([{ key: `verify:${user.id}`, max: 3 }], 60)) return { error: "We've sent a few already. Check your spam folder, or try again in an hour." };
  await recordAttempt([`verify:${user.id}`], false);
  await sendVerification(user.id, user.email);
  return { ok: `Sent. Check ${user.email}.` };
}

async function checkPassword(userId: string, given: FormDataEntryValue | null) {
  const keys = [`password:${userId}`];
  if (await blockedFor([{ key: keys[0], max: 5 }])) return "Too many wrong passwords. Wait 15 minutes and try again.";
  const [row] = await db.select({ hash: users.passwordHash }).from(users).where(eq(users.id, userId));
  const ok = Boolean(row) && (await verifyPassword(String(given ?? "").slice(0, 200), row.hash));
  await recordAttempt(keys, ok);
  return ok ? null : "Your current password isn't right.";
}

export async function changePassword(_: AccountState, form: FormData): Promise<AccountState> {
  const user = await requireUser();
  const wrong = await checkPassword(user.id, form.get("current"));
  if (wrong) return { error: wrong };
  const parsed = password.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  await db.update(users).set({ passwordHash: await hashPassword(parsed.data) }).where(eq(users.id, user.id));
  await endOtherSessions(user.id, user.sessionId);
  await sendNotice(user.email, "password-changed", "Your Reelhouse password was changed", "Your password was changed",
    ["Your password was changed from the account page, and other devices were signed out.", "If this wasn't you, reset it straight away."], { label: "Reset password", path: "/forgot" });
  revalidatePath("/account");
  return { ok: "Password changed. Other devices were signed out." };
}

export async function changeEmail(_: AccountState, form: FormData): Promise<AccountState> {
  const user = await requireUser();
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data === user.email) return { error: "That's already your email." };
  const wrong = await checkPassword(user.id, form.get("current"));
  if (wrong) return { error: wrong };
  // Don't say whether the new address is taken; the confirm step checks again.
  await sendEmailChange(user.id, parsed.data);
  return { ok: `We sent a link to ${parsed.data}. Your email changes once you open it.` };
}

export async function signOutDevice(sessionId: string): Promise<AccountState> {
  const user = await requireUser();
  if (sessionId === user.sessionId) return { error: "Use Sign out for this device." };
  await db.delete(sessions).where(and(eq(sessions.id, sessionId), eq(sessions.userId, user.id)));
  revalidatePath("/account");
  return { ok: "Signed out." };
}

export async function signOutOthers(): Promise<AccountState> {
  const user = await requireUser();
  await endOtherSessions(user.id, user.sessionId);
  revalidatePath("/account");
  return { ok: "Every other device is signed out." };
}

export async function deleteAccount(_: AccountState, form: FormData): Promise<AccountState> {
  const user = await requireUser();
  if (String(form.get("confirm") ?? "").trim().toLowerCase() !== user.email) return { error: "Type your email exactly to confirm." };
  const wrong = await checkPassword(user.id, form.get("current"));
  if (wrong) return { error: wrong };
  if (user.role === "admin") {
    const [{ n }] = await db.$count(users, eq(users.role, "admin")).then((c) => [{ n: c }]);
    if (n <= 1) return { error: "You're the only admin. Make someone else an admin first." };
  }
  await cancelForDeletion(user.id);
  await sendNotice(user.email, "account-deleted", "Your Reelhouse account is deleted", "Your account is deleted",
    ["Your profiles, lists and history are gone, and your plan is cancelled. You won't be charged again.", "Thanks for watching."]);
  await endSession();
  await db.delete(users).where(eq(users.id, user.id));
  redirect("/?deleted=1");
}
