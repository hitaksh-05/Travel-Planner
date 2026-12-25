CREATE TABLE "app"."idea_votes" (
	"idea_id" uuid NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"in_favour" boolean NOT NULL,
	CONSTRAINT "idea_votes_idea_id_user_id_pk" PRIMARY KEY("idea_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "app"."private_budgets" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"currency" text NOT NULL,
	"target_minor" bigint,
	CONSTRAINT "private_budgets_trip_id_user_id_pk" PRIMARY KEY("trip_id","user_id"),
	CONSTRAINT "private_budgets_currency" CHECK ("app"."private_budgets"."currency" ~ '^[A-Z]{3}$'),
	CONSTRAINT "private_budgets_target" CHECK ("app"."private_budgets"."target_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."private_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"title" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "private_expenses_amount" CHECK ("app"."private_expenses"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app"."trip_ideas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"city_id" uuid NOT NULL,
	"activity_id" uuid,
	"name" text,
	"note" text DEFAULT '' NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_ideas_activity" CHECK ("app"."trip_ideas"."activity_id" is null or "app"."trip_ideas"."name" is not null)
);
--> statement-breakpoint
CREATE TABLE "app"."trip_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"role" text NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_invites_token" UNIQUE("token_hash"),
	CONSTRAINT "trip_invites_role" CHECK ("app"."trip_invites"."role" in ('editor', 'viewer'))
);
--> statement-breakpoint
ALTER TABLE "app"."idea_votes" ADD CONSTRAINT "idea_votes_idea_id_trip_ideas_id_fk" FOREIGN KEY ("idea_id") REFERENCES "app"."trip_ideas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."idea_votes" ADD CONSTRAINT "idea_votes_member" FOREIGN KEY ("trip_id","user_id") REFERENCES "app"."trip_members"("trip_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."private_budgets" ADD CONSTRAINT "private_budgets_member" FOREIGN KEY ("trip_id","user_id") REFERENCES "app"."trip_members"("trip_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."private_expenses" ADD CONSTRAINT "private_expenses_budget" FOREIGN KEY ("trip_id","user_id") REFERENCES "app"."private_budgets"("trip_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_ideas" ADD CONSTRAINT "trip_ideas_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_ideas" ADD CONSTRAINT "trip_ideas_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "app"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_ideas" ADD CONSTRAINT "trip_ideas_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "app"."activities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_ideas" ADD CONSTRAINT "trip_ideas_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_invites" ADD CONSTRAINT "trip_invites_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idea_votes_trip_id_user_id_index" ON "app"."idea_votes" USING btree ("trip_id","user_id");--> statement-breakpoint
CREATE INDEX "private_expenses_trip_id_user_id_index" ON "app"."private_expenses" USING btree ("trip_id","user_id");--> statement-breakpoint
CREATE INDEX "trip_ideas_trip_id_index" ON "app"."trip_ideas" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "trip_ideas_city_id_index" ON "app"."trip_ideas" USING btree ("city_id");--> statement-breakpoint
CREATE INDEX "trip_ideas_activity_id_index" ON "app"."trip_ideas" USING btree ("activity_id");--> statement-breakpoint
CREATE INDEX "trip_ideas_created_by_index" ON "app"."trip_ideas" USING btree ("created_by");--> statement-breakpoint
CREATE INDEX "trip_invites_trip_id_index" ON "app"."trip_invites" USING btree ("trip_id");