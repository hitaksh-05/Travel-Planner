ALTER TABLE "app"."activities" ALTER COLUMN "cost_inr" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."planned_activities" ALTER COLUMN "cost_minor" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "app"."planned_activities" ALTER COLUMN "cost_minor" DROP NOT NULL;--> statement-breakpoint
-- Until now an empty cost was stored as 0. It stays 0, which is shown as free, only where the catalogue says so.
UPDATE "app"."planned_activities" SET "cost_minor" = NULL
WHERE "cost_minor" = 0 AND NOT EXISTS (
  SELECT FROM "app"."activities" WHERE "activities"."id" = "planned_activities"."activity_id" AND "activities"."cost_inr" = 0
);
