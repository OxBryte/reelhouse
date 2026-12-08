CREATE TABLE "transcode_workers" (
	"id" text PRIMARY KEY NOT NULL,
	"encoder" text NOT NULL,
	"job_id" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "detected" jsonb;