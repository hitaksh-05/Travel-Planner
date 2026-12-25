CREATE TABLE "app"."catalogue_deletions" (
	"kind" text NOT NULL,
	"key" text NOT NULL,
	CONSTRAINT "catalogue_deletions_kind_key_pk" PRIMARY KEY("kind","key"),
	CONSTRAINT "catalogue_deletions_kind" CHECK ("app"."catalogue_deletions"."kind" in ('city', 'itinerary'))
);
--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "admin_edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."itineraries" ADD COLUMN "admin_edited_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."users" ADD COLUMN "is_system" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."users" ADD CONSTRAINT "users_system" CHECK (not "app"."users"."is_system" or ("app"."users"."role" = 'user' and position('@' in "app"."users"."email") = 0));