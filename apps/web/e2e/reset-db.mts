/**
 * Recreates the end-to-end database from the migrations, so every run starts empty.
 * Refuses any database whose name doesn't end in _e2e or _test, so it can't wipe real data.
 */
import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { E2E_DB } from "./env.ts";

const url = new URL(E2E_DB);
const name = url.pathname.slice(1);
if (!/_(e2e|test)$/.test(name)) throw new Error(`Refusing to reset "${name}": test databases must end in _e2e or _test`);

const admin = new pg.Client({ connectionString: Object.assign(new URL(E2E_DB), { pathname: "/postgres" }).toString() });
await admin.connect();
await admin.query(`drop database if exists "${name}" with (force)`);
await admin.query(`create database "${name}"`);
await admin.end();

const pool = new pg.Pool({ connectionString: E2E_DB });
await migrate(drizzle(pool), { migrationsFolder: path.resolve(import.meta.dirname, "../../../packages/db/drizzle") });
await pool.end();
console.log(`e2e database ${name} is ready`);
