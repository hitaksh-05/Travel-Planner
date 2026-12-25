-- Finds a part of a name quickly. Kept in this schema, as "unaccent" is.
CREATE EXTENSION IF NOT EXISTS "pg_trgm" WITH SCHEMA "app";
--> statement-breakpoint
ALTER EXTENSION "pg_trgm" SET SCHEMA "app";
--> statement-breakpoint
CREATE TABLE "app"."loaded_data" (
	"name" text PRIMARY KEY NOT NULL,
	"version" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "geoname_id" integer;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "admin" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "population" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."cities" ADD COLUMN "search" text DEFAULT '' NOT NULL;--> statement-breakpoint
CREATE INDEX "cities_search" ON "app"."cities" USING gin ("search" app.gin_trgm_ops);--> statement-breakpoint
ALTER TABLE "app"."cities" ADD CONSTRAINT "cities_geoname_id" UNIQUE("geoname_id");--> statement-breakpoint
ALTER TABLE "app"."cities" ADD CONSTRAINT "cities_population" CHECK ("app"."cities"."population" >= 0);
--> statement-breakpoint
-- One name per line. The country comes after a tab, so that it does not count as the start of a name.
CREATE FUNCTION "app"."set_city_search"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
begin
  new.search := lower(app.unaccent(normalize(
    E'\n' || new.name || E'\n' || array_to_string(new.aliases, E'\n') || E'\n\t' || new.country_name, NFC)));
  return new;
end
$$;
--> statement-breakpoint
CREATE TRIGGER "cities_search" BEFORE INSERT OR UPDATE OF "name", "aliases", "country_name", "search" ON "app"."cities"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_city_search"();
--> statement-breakpoint
UPDATE "app"."cities" SET "name" = "name";
