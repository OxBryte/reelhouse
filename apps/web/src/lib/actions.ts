"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, asc, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { listItems, profiles, progress, ratings, users } from "@reelhouse/db/schema";
import { endSession, hashPassword, requireProfile, requireUser, setProfile, startSession, verifyPassword } from "./session";
import { isValidTitleId } from "./titles";
import { blockedFor, recordAttempt } from "./rate-limit";
import { clientIp } from "./site";
import { sendVerification } from "./account-mail";
import { getAccess } from "./billing";

export type FormState = { error?: string; email?: string };

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200, "That password is too long."),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "");
  const parsed = credentials.safeParse({ email, password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };
  const ip = await clientIp();
  if (await blockedFor([{ key: `signup:${ip}`, max: 10 }], 60)) return { error: "Too many new accounts from here. Try again in an hour.", email };
  const [user] = await db.insert(users)
    .values({ email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password) })
    .onConflictDoNothing().returning({ id: users.id });
  await recordAttempt([`signup:${ip}`], false);
  if (!user) return { error: "That email already has an account. Sign in instead.", email };
  await startSession(user.id);
  await sendVerification(user.id, parsed.data.email);
  redirect("/plans");
}

const LOCKED = (m: number) => `Too many tries. For your safety, wait ${m} minutes or reset your password.`;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase().slice(0, 320);
  const password = String(form.get("password") ?? "").slice(0, 200);
  const keys = [`email:${email}`, `ip:${await clientIp()}`];
  const wait = await blockedFor([{ key: keys[0], max: 5 }, { key: keys[1], max: 30 }]);
  if (wait) return { error: LOCKED(wait), email };
  const [user] = await db.select().from(users).where(eq(users.email, email));
  // Hash either way, so timing doesn't reveal which emails exist.
  const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
  await recordAttempt(keys, ok);
  if (!user || !ok) return { error: "That email and password don't match. Check both and try again.", email };
  await startSession(user.id);
  redirect("/profiles");
}

/** `tv` sends a TV back to its own sign-in screen. */
export async function signOut(tv?: boolean | FormData) {
  await endSession();
  redirect(tv === true ? "/tv/activate" : "/");
}

const profileInput = z.object({
  name: z.string().trim().min(1, "Give the profile a name.").max(20, "Keep the name under 20 characters."),
  avatar: z.coerce.number().int().min(0).max(5),
  kids: z.boolean(),
});
const MAX_PROFILES = 5;

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = profileInput.safeParse({ name: form.get("name"), avatar: form.get("avatar"), kids: form.get("kids") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const id = z.uuid().safeParse(form.get("id"));
  if (id.success) {
    await db.update(profiles).set(parsed.data).where(and(eq(profiles.id, id.data), eq(profiles.userId, user.id)));
  } else {
    const [{ n }] = await db.select({ n: count() }).from(profiles).where(eq(profiles.userId, user.id));
    const access = await getAccess(user);
    const limit = access.ok ? access.plan.profiles : 1;
    if (n >= Math.min(limit, MAX_PROFILES)) {
      return { error: access.ok && limit < MAX_PROFILES ? `${access.plan.name} includes ${limit} profiles. Upgrade your plan for up to ${MAX_PROFILES}.` : `You can have up to ${limit} profile${limit === 1 ? "" : "s"}.` };
    }
    await db.insert(profiles).values({ ...parsed.data, userId: user.id });
  }
  revalidatePath("/profiles");
  return {};
}

export async function deleteProfile(id: string) {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return;
  await db.delete(profiles).where(and(eq(profiles.id, id), eq(profiles.userId, user.id)));
  revalidatePath("/profiles");
}

/** `tv` keeps the person in TV mode afterwards. */
export async function chooseProfile(id: string, tv = false) {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return;
  const all = await db.select({ id: profiles.id }).from(profiles).where(eq(profiles.userId, user.id)).orderBy(asc(profiles.createdAt));
  const index = all.findIndex((p) => p.id === id);
  if (index < 0) return;
  // After a downgrade, the newest profiles over the plan's limit are kept but can't be opened.
  const access = await getAccess(user);
  if (!access.ok) redirect("/plans");
  if (index >= access.plan.profiles) redirect(`${tv ? "/tv" : ""}/profiles?locked=${access.plan.profiles}`);
  await setProfile(id);
  redirect(tv ? "/tv" : "/browse");
}

export async function setInList(titleId: string, saved: boolean) {
  const profile = await requireProfile();
  if (!isValidTitleId(titleId)) return;
  if (saved) await db.insert(listItems).values({ profileId: profile.id, titleId }).onConflictDoNothing();
  else await db.delete(listItems).where(and(eq(listItems.profileId, profile.id), eq(listItems.titleId, titleId)));
  revalidatePath("/browse");
  revalidatePath("/my-list");
}

export async function rate(titleId: string, value: number) {
  const profile = await requireProfile();
  if (!isValidTitleId(titleId) || ![-1, 0, 1, 2].includes(value)) return;
  if (value === 0) await db.delete(ratings).where(and(eq(ratings.profileId, profile.id), eq(ratings.titleId, titleId)));
  else await db.insert(ratings).values({ profileId: profile.id, titleId, value })
    .onConflictDoUpdate({ target: [ratings.profileId, ratings.titleId], set: { value } });
  revalidatePath("/browse");
}

export async function removeProgress(titleId: string) {
  const profile = await requireProfile();
  await db.delete(progress).where(and(eq(progress.profileId, profile.id), eq(progress.titleId, titleId)));
  revalidatePath("/browse");
}
