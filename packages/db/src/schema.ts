import { boolean, index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the cookie token, so a leaked table can't be replayed. */
    id: text("id").primaryKey(),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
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
