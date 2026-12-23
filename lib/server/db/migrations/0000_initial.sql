-- The migration history is kept in this schema too, so it exists already.
CREATE SCHEMA IF NOT EXISTS "app";
--> statement-breakpoint
-- For search that ignores accents. Kept in this schema so that it is never in public.
CREATE EXTENSION IF NOT EXISTS "unaccent" WITH SCHEMA "app";
--> statement-breakpoint
-- It may be installed already, in another schema: Supabase often uses "extensions".
ALTER EXTENSION "unaccent" SET SCHEMA "app";
--> statement-breakpoint
CREATE TABLE "app"."accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"city_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"description" text NOT NULL,
	"image_url" text,
	"cost_inr" integer NOT NULL,
	"duration_min" integer NOT NULL,
	CONSTRAINT "activities_key_unique" UNIQUE("key"),
	CONSTRAINT "activities_category" CHECK ("app"."activities"."category" in ('sightseeing', 'food', 'culture', 'adventure', 'shopping', 'entertainment', 'other')),
	CONSTRAINT "activities_cost" CHECK ("app"."activities"."cost_inr" >= 0),
	CONSTRAINT "activities_duration" CHECK ("app"."activities"."duration_min" > 0)
);
--> statement-breakpoint
CREATE TABLE "app"."cities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"name" text NOT NULL,
	"aliases" text[] DEFAULT '{}' NOT NULL,
	"country_name" text NOT NULL,
	"country_code" text NOT NULL,
	"region" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"image_url" text,
	"description" text NOT NULL,
	"cost_level" text NOT NULL,
	"daily_cost_inr" integer NOT NULL,
	"popularity" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "cities_key_unique" UNIQUE("key"),
	CONSTRAINT "cities_country_code" CHECK ("app"."cities"."country_code" ~ '^[A-Z]{2}$'),
	CONSTRAINT "cities_position" CHECK ("app"."cities"."lat" between -90 and 90 and "app"."cities"."lng" between -180 and 180),
	CONSTRAINT "cities_cost_level" CHECK ("app"."cities"."cost_level" in ('budget', 'moderate', 'luxury')),
	CONSTRAINT "cities_daily_cost" CHECK ("app"."cities"."daily_cost_inr" >= 0),
	CONSTRAINT "cities_popularity" CHECK ("app"."cities"."popularity" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "app"."email_usage" (
	"day" date PRIMARY KEY NOT NULL,
	"count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."exchange_rates" (
	"currency" text PRIMARY KEY NOT NULL,
	"rate" double precision NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "exchange_rates_currency" CHECK ("app"."exchange_rates"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "exchange_rates_rate" CHECK ("app"."exchange_rates"."rate" > 0 and "app"."exchange_rates"."rate" < 'infinity')
);
--> statement-breakpoint
CREATE TABLE "app"."expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"date" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expenses_category" CHECK ("app"."expenses"."category" in ('transport', 'accommodation', 'activities', 'food', 'misc')),
	CONSTRAINT "expenses_amount" CHECK ("app"."expenses"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."itineraries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"country" text NOT NULL,
	"region" text NOT NULL,
	"cover_url" text,
	"travel_styles" text[] DEFAULT '{}' NOT NULL,
	"best_time" text NOT NULL,
	"budget_category" text NOT NULL,
	"guide_price_inr" integer NOT NULL,
	"cost_breakdown" jsonb NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"published" boolean DEFAULT true NOT NULL,
	CONSTRAINT "itineraries_key_unique" UNIQUE("key"),
	CONSTRAINT "itineraries_budget_category" CHECK ("app"."itineraries"."budget_category" in ('budget', 'moderate', 'premium')),
	CONSTRAINT "itineraries_guide_price" CHECK ("app"."itineraries"."guide_price_inr" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."itinerary_days" (
	"itinerary_id" uuid NOT NULL,
	"day_number" integer NOT NULL,
	"city_id" uuid NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"activities" text[] DEFAULT '{}' NOT NULL,
	"cost_inr" integer DEFAULT 0 NOT NULL,
	"food_inr" integer DEFAULT 0 NOT NULL,
	"transport_inr" integer DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	CONSTRAINT "itinerary_days_itinerary_id_day_number_pk" PRIMARY KEY("itinerary_id","day_number"),
	CONSTRAINT "itinerary_days_number" CHECK ("app"."itinerary_days"."day_number" >= 1),
	CONSTRAINT "itinerary_days_costs" CHECK ("app"."itinerary_days"."cost_inr" >= 0 and "app"."itinerary_days"."food_inr" >= 0 and "app"."itinerary_days"."transport_inr" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."planned_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stop_id" uuid NOT NULL,
	"activity_id" uuid,
	"name" text NOT NULL,
	"category" text DEFAULT 'other' NOT NULL,
	"image_url" text,
	"day_offset" integer,
	"start_time" text,
	"duration_min" integer,
	"cost_minor" bigint DEFAULT 0 NOT NULL,
	"cost_basis" text DEFAULT 'person' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "planned_activities_category" CHECK ("app"."planned_activities"."category" in ('sightseeing', 'food', 'culture', 'adventure', 'shopping', 'entertainment', 'other')),
	CONSTRAINT "planned_activities_day_offset" CHECK ("app"."planned_activities"."day_offset" >= 0),
	CONSTRAINT "planned_activities_start_time" CHECK ("app"."planned_activities"."start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "planned_activities_duration" CHECK ("app"."planned_activities"."duration_min" > 0),
	CONSTRAINT "planned_activities_cost" CHECK ("app"."planned_activities"."cost_minor" >= 0),
	CONSTRAINT "planned_activities_cost_basis" CHECK ("app"."planned_activities"."cost_basis" in ('person', 'group')),
	CONSTRAINT "planned_activities_position" CHECK ("app"."planned_activities"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"count" integer NOT NULL,
	"resets_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."saved_cities" (
	"user_id" uuid NOT NULL,
	"city_id" uuid NOT NULL,
	CONSTRAINT "saved_cities_user_id_city_id_pk" PRIMARY KEY("user_id","city_id")
);
--> statement-breakpoint
CREATE TABLE "app"."saved_itineraries" (
	"user_id" uuid NOT NULL,
	"itinerary_id" uuid NOT NULL,
	CONSTRAINT "saved_itineraries_user_id_itinerary_id_pk" PRIMARY KEY("user_id","itinerary_id")
);
--> statement-breakpoint
CREATE TABLE "app"."sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "app"."stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"city_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"nights" integer NOT NULL,
	CONSTRAINT "stops_position" CHECK ("app"."stops"."position" >= 0),
	CONSTRAINT "stops_nights" CHECK ("app"."stops"."nights" between 0 and 365)
);
--> statement-breakpoint
CREATE TABLE "app"."trip_members" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"role" text NOT NULL,
	CONSTRAINT "trip_members_trip_id_user_id_pk" PRIMARY KEY("trip_id","user_id"),
	CONSTRAINT "trip_members_role" CHECK ("app"."trip_members"."role" in ('owner', 'editor', 'viewer'))
);
--> statement-breakpoint
CREATE TABLE "app"."trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_by" uuid NOT NULL,
	"client_token" uuid NOT NULL,
	"title" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"cover_url" text,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"travellers" integer DEFAULT 1 NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"inr_rate" double precision DEFAULT 1 NOT NULL,
	"target_minor" bigint,
	"estimate_accommodation" boolean DEFAULT true NOT NULL,
	"estimate_food" boolean DEFAULT true NOT NULL,
	"is_public" boolean DEFAULT false NOT NULL,
	"share_key" text,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trips_share_key_unique" UNIQUE("share_key"),
	CONSTRAINT "trips_dates" CHECK ("app"."trips"."end_date" >= "app"."trips"."start_date" and "app"."trips"."end_date" - "app"."trips"."start_date" <= 365),
	CONSTRAINT "trips_travellers" CHECK ("app"."trips"."travellers" between 1 and 50),
	CONSTRAINT "trips_currency" CHECK ("app"."trips"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "trips_inr_rate" CHECK ("app"."trips"."inr_rate" > 0 and "app"."trips"."inr_rate" < 'infinity'),
	CONSTRAINT "trips_target" CHECK ("app"."trips"."target_minor" >= 0),
	CONSTRAINT "trips_public" CHECK (not "app"."trips"."is_public" or "app"."trips"."share_key" is not null)
);
--> statement-breakpoint
CREATE TABLE "app"."users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"currency" text DEFAULT 'INR' NOT NULL,
	"role" text DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_currency" CHECK ("app"."users"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "users_role" CHECK ("app"."users"."role" in ('user', 'admin'))
);
--> statement-breakpoint
CREATE TABLE "app"."verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."activities" ADD CONSTRAINT "activities_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."expenses" ADD CONSTRAINT "expenses_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."itinerary_days" ADD CONSTRAINT "itinerary_days_itinerary_id_itineraries_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "app"."itineraries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."itinerary_days" ADD CONSTRAINT "itinerary_days_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."planned_activities" ADD CONSTRAINT "planned_activities_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "app"."stops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."planned_activities" ADD CONSTRAINT "planned_activities_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "app"."activities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."saved_cities" ADD CONSTRAINT "saved_cities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."saved_cities" ADD CONSTRAINT "saved_cities_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."saved_itineraries" ADD CONSTRAINT "saved_itineraries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."saved_itineraries" ADD CONSTRAINT "saved_itineraries_itinerary_id_itineraries_id_fk" FOREIGN KEY ("itinerary_id") REFERENCES "app"."itineraries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."stops" ADD CONSTRAINT "stops_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."stops" ADD CONSTRAINT "stops_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_members" ADD CONSTRAINT "trip_members_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_members" ADD CONSTRAINT "trip_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trips" ADD CONSTRAINT "trips_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "accounts_user_id_index" ON "app"."accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "activities_city_id_index" ON "app"."activities" USING btree ("city_id");--> statement-breakpoint
CREATE INDEX "expenses_trip_id_index" ON "app"."expenses" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "itinerary_days_city_id_index" ON "app"."itinerary_days" USING btree ("city_id");--> statement-breakpoint
CREATE INDEX "planned_activities_stop_id_index" ON "app"."planned_activities" USING btree ("stop_id");--> statement-breakpoint
CREATE INDEX "planned_activities_activity_id_index" ON "app"."planned_activities" USING btree ("activity_id");--> statement-breakpoint
CREATE INDEX "rate_limits_resets_at_index" ON "app"."rate_limits" USING btree ("resets_at");--> statement-breakpoint
CREATE INDEX "saved_cities_city_id_index" ON "app"."saved_cities" USING btree ("city_id");--> statement-breakpoint
CREATE INDEX "saved_itineraries_itinerary_id_index" ON "app"."saved_itineraries" USING btree ("itinerary_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_index" ON "app"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "stops_city_id_index" ON "app"."stops" USING btree ("city_id");--> statement-breakpoint
CREATE INDEX "trip_members_user_id_index" ON "app"."trip_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_members_one_owner" ON "app"."trip_members" USING btree ("trip_id") WHERE "app"."trip_members"."role" = 'owner';--> statement-breakpoint
CREATE UNIQUE INDEX "trips_client_token" ON "app"."trips" USING btree ("created_by","client_token");--> statement-breakpoint
CREATE INDEX "verifications_identifier_index" ON "app"."verifications" USING btree ("identifier");--> statement-breakpoint
-- Checked at commit, so that stops can swap places. Drizzle cannot express this; see schema.ts.
ALTER TABLE "app"."stops" ADD CONSTRAINT "stops_trip_id_position_unique" UNIQUE("trip_id","position") DEFERRABLE INITIALLY DEFERRED;
