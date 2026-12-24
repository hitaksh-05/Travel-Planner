ALTER TABLE "app"."activities" ADD COLUMN "image_credit" text;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "image_licence" text;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "image_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "image_credit" text;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "image_licence" text;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "image_checked_at" timestamp with time zone;