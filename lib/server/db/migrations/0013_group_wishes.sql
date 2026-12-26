CREATE TABLE "app"."group_plans" (
	"trip_id" uuid PRIMARY KEY NOT NULL,
	"start_city_id" uuid,
	"days" integer,
	"counted" integer DEFAULT 0 NOT NULL,
	"ceiling_inr" bigint,
	"wishes" text[] DEFAULT '{}' NOT NULL,
	"cap_inr" bigint,
	"kept_wishes" text[] DEFAULT '{}' NOT NULL,
	"round" jsonb
);
--> statement-breakpoint
CREATE TABLE "app"."group_wishes" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"budget_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"budget_inr" bigint NOT NULL,
	"wishes" text[] DEFAULT '{}' NOT NULL,
	"counted" boolean DEFAULT false NOT NULL,
	CONSTRAINT "group_wishes_trip_id_user_id_pk" PRIMARY KEY("trip_id","user_id"),
	CONSTRAINT "group_wishes_currency" CHECK ("app"."group_wishes"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "group_wishes_budget" CHECK ("app"."group_wishes"."budget_minor" > 0 and "app"."group_wishes"."budget_inr" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."town_traits" (
	"city_id" uuid PRIMARY KEY NOT NULL,
	"checked" text[] DEFAULT '{}' NOT NULL,
	"traits" text[] DEFAULT '{}' NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."group_plans" ADD CONSTRAINT "group_plans_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."group_plans" ADD CONSTRAINT "group_plans_start_city_id_cities_id_fk" FOREIGN KEY ("start_city_id") REFERENCES "app"."cities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."group_wishes" ADD CONSTRAINT "group_wishes_member" FOREIGN KEY ("trip_id","user_id") REFERENCES "app"."trip_members"("trip_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."town_traits" ADD CONSTRAINT "town_traits_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_plans_start_city_id_index" ON "app"."group_plans" USING btree ("start_city_id");--> statement-breakpoint
CREATE INDEX "cities_position" ON "app"."cities" USING btree ("lat","lng");