import { defineConfig } from "drizzle-kit";

// The web app owns the local env file; CI and servers set DATABASE_URL directly.
try { process.loadEnvFile("../../apps/web/.env.local"); } catch {}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
