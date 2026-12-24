CREATE TABLE "app"."trip_legs" (
	"trip_id" uuid NOT NULL,
	"from_stop_id" uuid PRIMARY KEY NOT NULL,
	"to_stop_id" uuid NOT NULL,
	"mode" text NOT NULL,
	"depart_date" date,
	"depart_time" text,
	"arrive_date" date,
	"arrive_time" text,
	"cost_minor" bigint,
	CONSTRAINT "trip_legs_to_stop" UNIQUE("to_stop_id"),
	CONSTRAINT "trip_legs_mode" CHECK ("app"."trip_legs"."mode" in ('car', 'train', 'flight', 'bus', 'ferry', 'other')),
	CONSTRAINT "trip_legs_stops" CHECK ("app"."trip_legs"."from_stop_id" <> "app"."trip_legs"."to_stop_id"),
	CONSTRAINT "trip_legs_depart" CHECK (("app"."trip_legs"."depart_date" is null) = ("app"."trip_legs"."depart_time" is null)),
	CONSTRAINT "trip_legs_arrive" CHECK (("app"."trip_legs"."arrive_date" is null) = ("app"."trip_legs"."arrive_time" is null)),
	CONSTRAINT "trip_legs_depart_time" CHECK ("app"."trip_legs"."depart_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "trip_legs_arrive_time" CHECK ("app"."trip_legs"."arrive_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
	CONSTRAINT "trip_legs_cost" CHECK ("app"."trip_legs"."cost_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "app"."trip_legs" ADD CONSTRAINT "trip_legs_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_legs" ADD CONSTRAINT "trip_legs_from_stop_id_stops_id_fk" FOREIGN KEY ("from_stop_id") REFERENCES "app"."stops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."trip_legs" ADD CONSTRAINT "trip_legs_to_stop_id_stops_id_fk" FOREIGN KEY ("to_stop_id") REFERENCES "app"."stops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trip_legs_trip_id_index" ON "app"."trip_legs" USING btree ("trip_id");