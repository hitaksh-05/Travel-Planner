ALTER TABLE "app"."users" ADD COLUMN "locale" text;--> statement-breakpoint
ALTER TABLE "app"."users" ADD CONSTRAINT "users_locale" CHECK ("app"."users"."locale" in ('en', 'es', 'fr', 'hi'));