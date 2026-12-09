"use server";
import { redirect } from "next/navigation";
import { filmsFor } from "@reelhouse/core/catalog";
import { requireMember } from "./access";
import { startParty } from "./party";
import { requireProfile } from "./session";

/** Starts a watch party for a film and opens it. */
export async function createParty(titleId: string) {
  const [{ user }, profile] = await Promise.all([requireMember(), requireProfile()]);
  if (profile.kids || !filmsFor(false).some((f) => f.id === titleId)) return { error: "That film can’t be watched together." };
  const party = await startParty(titleId, profile.id, user.id);
  redirect(`/party/${party.code}`);
}
