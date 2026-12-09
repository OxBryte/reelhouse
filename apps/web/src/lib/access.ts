import "server-only";
import { redirect } from "next/navigation";
import { getAccess } from "./billing";
import { requireUser } from "./session";

/** Signed in with a plan that can watch. Everyone else goes to pick a plan. */
export async function requireMember() {
  const user = await requireUser();
  const access = await getAccess(user);
  if (!access.ok) redirect("/plans");
  return { user, access };
}

/** Whole days from now until a date, rounded up. */
export function daysUntil(date: Date | null) {
  return date ? Math.ceil((date.getTime() - Date.now()) / 86_400_000) : null;
}
