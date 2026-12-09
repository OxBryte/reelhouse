import { sql } from "drizzle-orm";
import { bigint, boolean, index, integer, jsonb, pgTable, primaryKey, real, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  /** "admin" can open the studio. Grant it with `npm run make-admin -- <email>`. */
  role: text("role").$type<Role>().notNull().default("viewer"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export type Role = "viewer" | "admin";

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie token, so a leaked table can't be replayed. */
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    /** Shown on the account page so people can spot devices they don't recognise. */
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    avatar: integer("avatar").notNull().default(0),
    kids: boolean("kids").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("profiles_user_idx").on(t.userId)],
);

const profileId = () => uuid("profile_id").notNull().references(() => profiles.id, { onDelete: "cascade" });

export const listItems = pgTable(
  "list_items",
  { profileId: profileId(), titleId: text("title_id").notNull(), createdAt: createdAt() },
  (t) => [primaryKey({ columns: [t.profileId, t.titleId] })],
);

export const ratings = pgTable(
  "ratings",
  {
    profileId: profileId(),
    titleId: text("title_id").notNull(),
    /** -1 not for me, 1 like, 2 love */
    value: integer("value").notNull(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.titleId] })],
);

export const progress = pgTable(
  "progress",
  {
    profileId: profileId(),
    titleId: text("title_id").notNull(),
    position: integer("position").notNull(),
    duration: integer("duration").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.titleId] })],
);

// ---------------------------------------------------------------- video pipeline

export type MediaStatus = "queued" | "processing" | "ready" | "failed";
export type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";

export type StoredRendition = { name: string; width: number; height: number; videoKbps: number; audioKbps: number };

/** What's been made for a title. One row per title; the files live in media storage. */
export const mediaAssets = pgTable("media_assets", {
  titleId: text("title_id").primaryKey(),
  status: text("status").$type<MediaStatus>().notNull().default("queued"),
  renditions: jsonb("renditions").$type<StoredRendition[]>().notNull().default([]),
  duration: real("duration"),
  thumbnails: boolean("thumbnails").notNull().default(false),
  bytes: bigint("bytes", { mode: "number" }),
  /** Bumped on every successful run, so caches and links never mix two versions. */
  revision: integer("revision").notNull().default(0),
  /** What the worker found on its own, kept so the studio can undo manual marker edits. */
  detected: jsonb("detected").$type<{ introStart: number | null; introEnd: number | null; creditsStart: number | null }>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Work queue for the transcoder. Workers claim rows with FOR UPDATE SKIP LOCKED, so any
 * number of them can share the table without a separate queue service.
 */
export const transcodeJobs = pgTable(
  "transcode_jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    titleId: text("title_id").notNull(),
    status: text("status").$type<JobStatus>().notNull().default("queued"),
    step: text("step"),
    /** 0..1 */
    progress: real("progress").notNull().default(0),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(3),
    error: text("error"),
    runAfter: timestamp("run_after", { withTimezone: true }).notNull().defaultNow(),
    lockedBy: text("locked_by"),
    /** Refreshed while a worker is busy; a stale one means the worker died. */
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("transcode_jobs_ready_idx").on(t.status, t.runAfter),
    // One live job per title.
    uniqueIndex("transcode_jobs_one_live_idx").on(t.titleId).where(sql`${t.status} in ('queued', 'running')`),
  ],
);

/** Each worker checks in while it runs, so the studio can show who's online and what they're doing. */
export const transcodeWorkers = pgTable("transcode_workers", {
  id: text("id").primaryKey(),
  encoder: text("encoder").notNull(),
  jobId: uuid("job_id"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
});

export const subtitleTracks = pgTable(
  "subtitle_tracks",
  {
    titleId: text("title_id").notNull(),
    lang: text("lang").notNull(),
    label: text("label").notNull(),
    /** Machine-made transcript, shown with "(auto)". */
    auto: boolean("auto").notNull().default(false),
    file: text("file").notNull(),
    source: text("source").$type<"archive" | "upload">().notNull(),
  },
  (t) => [primaryKey({ columns: [t.titleId, t.lang, t.auto] })],
);

export const titleMarkers = pgTable("title_markers", {
  titleId: text("title_id").primaryKey(),
  introStart: real("intro_start"),
  introEnd: real("intro_end"),
  creditsStart: real("credits_start"),
  /** "auto" rows may be replaced by the worker; "manual" ones never are. */
  source: text("source").$type<"auto" | "manual">().notNull().default("auto"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------------------------------------------------------------- studio

/** Every change made in the studio: who, what, and to which title. */
export const studioAudit = pgTable(
  "studio_audit",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    email: text("email").notNull(),
    action: text("action").notNull(),
    titleId: text("title_id"),
    detail: jsonb("detail").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (t) => [index("studio_audit_created_idx").on(t.createdAt), index("studio_audit_title_idx").on(t.titleId)],
);

// ---------------------------------------------------------------- accounts

export type TokenKind = "verify" | "reset" | "email";

/** One-time links sent by email. Only a hash is stored, like session tokens. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").$type<TokenKind>().notNull(),
    /** For an email change, the new address. */
    data: jsonb("data").$type<{ email?: string }>(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("auth_tokens_user_idx").on(t.userId, t.kind)],
);

/** Sign-in and reset attempts, for slowing down password guessing. */
export const authAttempts = pgTable(
  "auth_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** "email:someone@x.com" or "ip:1.2.3.4" */
    key: text("key").notNull(),
    ok: boolean("ok").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("auth_attempts_key_idx").on(t.key, t.at)],
);

/** Every email the site sends. With no mail service set up, this is the inbox you read in development. */
export const outbox = pgTable(
  "outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    to: text("to").notNull(),
    subject: text("subject").notNull(),
    text: text("text").notNull(),
    html: text("html").notNull(),
    kind: text("kind").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("outbox_created_idx").on(t.createdAt)],
);

// ---------------------------------------------------------------- billing

export type BillingProvider = "demo" | "stripe";
export type SubStatus = "trialing" | "active" | "past_due" | "canceled" | "incomplete" | "unpaid";

/** The payment provider's customer record for each account. */
export const billingCustomers = pgTable("billing_customers", {
  userId: uuid("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").$type<BillingProvider>().notNull(),
  customerId: text("customer_id").notNull().unique(),
  createdAt: createdAt(),
});

/** One subscription per account, kept in step with the provider through its events. */
export const subscriptions = pgTable("subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  provider: text("provider").$type<BillingProvider>().notNull(),
  providerId: text("provider_id").notNull().unique(),
  plan: text("plan").notNull(),
  status: text("status").$type<SubStatus>().notNull(),
  currentPeriodStart: timestamp("current_period_start", { withTimezone: true }).notNull(),
  currentPeriodEnd: timestamp("current_period_end", { withTimezone: true }).notNull(),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
  trialEnd: timestamp("trial_end", { withTimezone: true }),
  canceledAt: timestamp("canceled_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = pgTable(
  "invoices",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider").$type<BillingProvider>().notNull(),
    providerId: text("provider_id").notNull().unique(),
    amount: integer("amount").notNull(),
    currency: text("currency").notNull().default("usd"),
    status: text("status").$type<"paid" | "open" | "failed" | "void">().notNull(),
    description: text("description").notNull(),
    url: text("url"),
    createdAt: createdAt(),
  },
  (t) => [index("invoices_user_idx").on(t.userId, t.createdAt)],
);

/** Provider events already handled, so a resent webhook is never applied twice. */
export const billingEvents = pgTable("billing_events", {
  id: text("id").primaryKey(),
  provider: text("provider").$type<BillingProvider>().notNull(),
  type: text("type").notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  error: text("error"),
});

/** The demo provider's stand-in for a hosted checkout page. */
export const demoCheckouts = pgTable("demo_checkouts", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  plan: text("plan").notNull(),
  trial: boolean("trial").notNull(),
  amount: integer("amount").notNull(),
  status: text("status").$type<"open" | "paid" | "expired">().notNull().default("open"),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

// ---------------------------------------------------------------- playback

/** Who is watching right now, for the plan's screen limit. A row goes stale when its device stops checking in. */
export const playbackSessions = pgTable(
  "playback_sessions",
  {
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    deviceId: text("device_id").notNull(),
    profileId: uuid("profile_id").references(() => profiles.id, { onDelete: "set null" }),
    titleId: text("title_id").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    seenAt: timestamp("seen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.deviceId] })],
);

// ---------------------------------------------------------------- watch parties

/**
 * A group watching one film in sync. Playback is stored as an anchor: at `stateAt` the film
 * was at `position` and either playing or paused, so anyone can work out where it is now.
 */
export const parties = pgTable(
  "parties",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    code: text("code").notNull(),
    titleId: text("title_id").notNull(),
    hostProfileId: uuid("host_profile_id").references(() => profiles.id, { onDelete: "set null" }),
    playing: boolean("playing").notNull().default(false),
    position: real("position").notNull().default(0),
    stateAt: timestamp("state_at", { withTimezone: true }).notNull().defaultNow(),
    /** Goes up with every playback change, so clients can ignore stale ones. */
    rev: integer("rev").notNull().default(0),
    anyoneControls: boolean("anyone_controls").notNull().default(false),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("parties_code_idx").on(t.code)],
);

export const partyMembers = pgTable(
  "party_members",
  {
    partyId: uuid("party_id").notNull().references(() => parties.id, { onDelete: "cascade" }),
    profileId: profileId(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    leftAt: timestamp("left_at", { withTimezone: true }),
  },
  (t) => [primaryKey({ columns: [t.partyId, t.profileId] })],
);

export type PartyMessageKind = "chat" | "reaction" | "system";

export const partyMessages = pgTable(
  "party_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    partyId: uuid("party_id").notNull().references(() => parties.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id").references(() => profiles.id, { onDelete: "set null" }),
    kind: text("kind").$type<PartyMessageKind>().notNull(),
    body: text("body").notNull(),
    /** Where in the film it was said, for replaying reactions later. */
    at: real("at"),
    createdAt: createdAt(),
  },
  (t) => [index("party_messages_party_idx").on(t.partyId, t.createdAt)],
);

// ---------------------------------------------------------------- TV sign-in

/**
 * Signing in a TV from a phone. The TV shows `code`; someone signed in on their phone types it
 * and approves. The TV holds a secret (stored here only as its hash, `id`) and polls with it,
 * so knowing the code alone can't take over the sign-in.
 */
export const tvLinks = pgTable(
  "tv_links",
  {
    id: text("id").primaryKey(),
    code: text("code").notNull(),
    userAgent: text("user_agent"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    approvedAt: timestamp("approved_at", { withTimezone: true }),
    usedAt: timestamp("used_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("tv_links_code_idx").on(t.code)],
);
