"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { listItems, profiles, progress, ratings, users } from "@reelhouse/db/schema";
import { endSession, hashPassword, requireProfile, requireUser, setProfile, startSession, verifyPassword } from "./session";
import { isValidTitleId } from "./titles";

export type FormState = { error?: string; email?: string };

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  password: z.string().min(8, "Use at least 8 characters for your password.").max(200, "That password is too long."),
});

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "");
  const parsed = credentials.safeParse({ email, password: form.get("password") });
  if (!parsed.success) return { error: parsed.error.issues[0].message, email };
  const [user] = await db.insert(users)
    .values({ email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password) })
    .onConflictDoNothing().returning({ id: users.id });
  if (!user) return { error: "That email already has an account. Sign in instead.", email };
  await startSession(user.id);
  redirect("/profiles");
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "").slice(0, 200);
  const [user] = await db.select().from(users).where(eq(users.email, email));
  // Hash either way, so timing doesn't reveal which emails exist.
  const ok = user ? await verifyPassword(password, user.passwordHash) : (await hashPassword(password), false);
  if (!user || !ok) return { error: "That email and password don't match. Check both and try again.", email };
  await startSession(user.id);
  redirect("/profiles");
}

export async function signOut() {
  await endSession();
  redirect("/");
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
    if (n >= MAX_PROFILES) return { error: "You can have up to 5 profiles." };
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

export async function chooseProfile(id: string) {
  const user = await requireUser();
  if (!z.uuid().safeParse(id).success) return;
  const [p] = await db.select({ id: profiles.id }).from(profiles).where(and(eq(profiles.id, id), eq(profiles.userId, user.id)));
  if (!p) return;
  await setProfile(p.id);
  redirect("/browse");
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
