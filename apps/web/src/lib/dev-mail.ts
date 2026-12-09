import "server-only";
import { getUser } from "./session";

/** The test inbox is open in development; in production only admins can read it. */
export async function canReadMail() {
  if (process.env.NODE_ENV !== "production") return true;
  return (await getUser())?.role === "admin";
}
