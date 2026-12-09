/** Everything the test server and the tests agree on. Nothing here touches the dev database. */
export const E2E_PORT = 5296;
export const E2E_URL = `http://localhost:${E2E_PORT}`;
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgres://localhost:5432/reelhouse_e2e";

export const serverEnv = {
  DATABASE_URL: E2E_DB,
  NEXT_DIST_DIR: ".next-e2e",
  APP_URL: E2E_URL,
  // Off, so tests never depend on TMDB or Stripe being reachable.
  TMDB_API_KEY: "",
  STRIPE_SECRET_KEY: "",
  STRIPE_WEBHOOK_SECRET: "",
  MEDIA_DIR: ".media-e2e",
  DEMO_TOOLS: "1",
  MEDIA_SECRET: "e2e-only-media-secret-not-for-real-use-0123456789",
};
