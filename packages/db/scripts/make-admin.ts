import { eq } from "drizzle-orm";
import { createDb } from "../src/index";
import { users } from "../src/schema";

try { process.loadEnvFile("../../apps/web/.env.local"); } catch {}

/** Gives (or with --remove, takes away) studio access for an existing account. */
async function main() {
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();
  if (!email) {
    console.error("Usage: npm run make-admin -- <email> [--remove]");
    process.exit(1);
  }
  const role = args.includes("--remove") ? "viewer" : "admin";
  const db = createDb(process.env.DATABASE_URL, 1);
  const [row] = await db.update(users).set({ role }).where(eq(users.email, email)).returning({ email: users.email });
  console.log(row ? `${row.email} is now ${role === "admin" ? "an admin" : "a viewer"}.` : `No account with the email ${email}.`);
  process.exit(row ? 0 : 1);
}

main();
