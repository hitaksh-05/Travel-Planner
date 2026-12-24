CREATE TABLE "app"."city_place_fetches" (
	"city_id" uuid PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone,
	"fetched_at" timestamp with time zone,
	"retry_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."daily_credits" (
	"day" date PRIMARY KEY NOT NULL,
	"credits" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "source" text;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "place_id" text;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "lat" double precision;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "lng" double precision;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "opening_hours" text;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD COLUMN "wikidata_id" text;--> statement-breakpoint
ALTER TABLE "app"."city_place_fetches" ADD CONSTRAINT "city_place_fetches_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "activities_place" ON "app"."activities" USING btree ("city_id","place_id");--> statement-breakpoint
ALTER TABLE "app"."activities" ADD CONSTRAINT "activities_source" CHECK ("app"."activities"."source" in ('geoapify'));--> statement-breakpoint
ALTER TABLE "app"."activities" ADD CONSTRAINT "activities_position" CHECK ("app"."activities"."lat" between -90 and 90 and "app"."activities"."lng" between -180 and 180);