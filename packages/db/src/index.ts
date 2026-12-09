import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

export { schema };
export { cancelTranscode, enqueueTranscodes, JOBS_CHANNEL } from "./jobs";
export type Db = ReturnType<typeof createDb>;

/** One pool per process. Apps wrap this so hot reload doesn't open a new pool each time. */
export function createDb(url = process.env.DATABASE_URL, max = 5) {
  if (!url) throw new Error("DATABASE_URL is not set");
  return drizzle(new Pool({ connectionString: url, max }), { schema });
}

/** NOTIFY channel for watch party events. Payload: JSON `{ partyId, ... }`. */
export const PARTY_CHANNEL = "party_events";
