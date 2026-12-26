CREATE TABLE "app"."split_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_id" uuid NOT NULL,
	"title" text,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"old_amount_minor" bigint,
	"old_currency" text,
	"from_id" uuid,
	"to_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_events_kind" CHECK ("app"."split_events"."kind" in ('added', 'changed', 'removed', 'paid', 'unpaid'))
);
--> statement-breakpoint
CREATE TABLE "app"."split_expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"client_token" uuid NOT NULL,
	"title" text NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"paid_by" uuid NOT NULL,
	"is_equal" boolean NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "split_expenses_amount" CHECK ("app"."split_expenses"."amount_minor" > 0),
	CONSTRAINT "split_expenses_currency" CHECK ("app"."split_expenses"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "app"."split_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"client_token" uuid NOT NULL,
	"from_id" uuid NOT NULL,
	"to_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "split_payments_amount" CHECK ("app"."split_payments"."amount_minor" > 0),
	CONSTRAINT "split_payments_people" CHECK ("app"."split_payments"."from_id" <> "app"."split_payments"."to_id"),
	CONSTRAINT "split_payments_currency" CHECK ("app"."split_payments"."currency" ~ '^[A-Z]{3}$')
);
--> statement-breakpoint
CREATE TABLE "app"."split_shares" (
	"expense_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"share_minor" bigint NOT NULL,
	CONSTRAINT "split_shares_expense_id_user_id_pk" PRIMARY KEY("expense_id","user_id"),
	CONSTRAINT "split_shares_amount" CHECK ("app"."split_shares"."share_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "app"."split_events" ADD CONSTRAINT "split_events_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."split_expenses" ADD CONSTRAINT "split_expenses_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."split_payments" ADD CONSTRAINT "split_payments_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."split_shares" ADD CONSTRAINT "split_shares_expense_id_split_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "app"."split_expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "split_events_trip_id_created_at_index" ON "app"."split_events" USING btree ("trip_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "split_expenses_client_token" ON "app"."split_expenses" USING btree ("trip_id","client_token");--> statement-breakpoint
CREATE UNIQUE INDEX "split_payments_client_token" ON "app"."split_payments" USING btree ("trip_id","client_token");