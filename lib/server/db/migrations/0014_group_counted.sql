CREATE TABLE "app"."group_counted" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "group_counted_trip_id_user_id_pk" PRIMARY KEY("trip_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "app"."group_counted" ADD CONSTRAINT "group_counted_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "app"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."group_counted" ADD CONSTRAINT "group_counted_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "group_counted_user_id_index" ON "app"."group_counted" USING btree ("user_id");