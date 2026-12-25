CREATE TABLE "app"."dismissed_findings" (
	"trip_id" uuid NOT NULL,
	"key" text NOT NULL,
	CONSTRAINT "dismissed_findings_trip_id_key_pk" PRIMARY KEY("trip_id","key")
);
--> statement-breakpoint
ALTER TABLE "app"."dismissed_findings" ADD CONSTRAINT "dismissed_findings_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;