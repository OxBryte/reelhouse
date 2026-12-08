CREATE TABLE "media_assets" (
	"title_id" text PRIMARY KEY NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"renditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duration" real,
	"thumbnails" boolean DEFAULT false NOT NULL,
	"bytes" bigint,
	"revision" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subtitle_tracks" (
	"title_id" text NOT NULL,
	"lang" text NOT NULL,
	"label" text NOT NULL,
	"auto" boolean DEFAULT false NOT NULL,
	"file" text NOT NULL,
	"source" text NOT NULL,
	CONSTRAINT "subtitle_tracks_title_id_lang_auto_pk" PRIMARY KEY("title_id","lang","auto")
);
--> statement-breakpoint
CREATE TABLE "title_markers" (
	"title_id" text PRIMARY KEY NOT NULL,
	"intro_start" real,
	"intro_end" real,
	"credits_start" real,
	"source" text DEFAULT 'auto' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transcode_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title_id" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"step" text,
	"progress" real DEFAULT 0 NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 3 NOT NULL,
	"error" text,
	"run_after" timestamp with time zone DEFAULT now() NOT NULL,
	"locked_by" text,
	"heartbeat_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "transcode_jobs_ready_idx" ON "transcode_jobs" USING btree ("status","run_after");--> statement-breakpoint
CREATE UNIQUE INDEX "transcode_jobs_one_live_idx" ON "transcode_jobs" USING btree ("title_id") WHERE "transcode_jobs"."status" in ('queued', 'running');