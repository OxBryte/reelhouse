"use server";
import { blockedFor, recordAttempt } from "./rate-limit";
import { requireUser } from "./session";
import { approveLink, normaliseCode } from "./tv";
import { isPartyCode } from "@reelhouse/core/party";

export type LinkState = { error?: string; done?: boolean };

/** Someone signed in on their phone approves the code their TV is showing. */
export async function approveTv(_: LinkState, form: FormData): Promise<LinkState> {
  const user = await requireUser();
  const key = `tv-link:${user.id}`;
  const wait = await blockedFor([{ key, max: 8 }]);
  if (wait) return { error: `Too many wrong codes. Try again in ${wait} minutes.` };
  const code = normaliseCode(String(form.get("code") ?? ""));
  const ok = isPartyCode(code) && await approveLink(code, user.id);
  await recordAttempt([key], ok);
  return ok ? { done: true } : { error: "That code didn’t work. Check it against the TV; codes last 10 minutes." };
}
