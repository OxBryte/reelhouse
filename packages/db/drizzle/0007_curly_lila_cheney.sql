CREATE TABLE "tv_links" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"user_agent" text,
	"user_id" uuid,
	"approved_at" timestamp with time zone,
	"used_at" timestamp with time zone,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tv_links" ADD CONSTRAINT "tv_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tv_links_code_idx" ON "tv_links" USING btree ("code");