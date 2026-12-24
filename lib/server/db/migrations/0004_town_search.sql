-- One name per line, then the state and the country on lines of their own. Those start with a tab, so that they do not
-- count as names. Without dots and commas, so that "dc" finds "D.C.".
CREATE OR REPLACE FUNCTION "app"."set_city_search"() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
begin
  new.search := translate(lower(app.unaccent(normalize(
    E'\n' || new.name || E'\n' || array_to_string(new.aliases, E'\n')
      || case when new.admin = '' then '' else E'\n\t' || new.admin end
      || E'\n\t' || new.country_name || E'\n', NFC))), '.,', '');
  return new;
end
$$;
--> statement-breakpoint
DROP TRIGGER "cities_search" ON "app"."cities";
--> statement-breakpoint
CREATE TRIGGER "cities_search" BEFORE INSERT OR UPDATE OF "name", "aliases", "admin", "country_name", "search" ON "app"."cities"
  FOR EACH ROW EXECUTE FUNCTION "app"."set_city_search"();
--> statement-breakpoint
UPDATE "app"."cities" SET "name" = "name";
--> statement-breakpoint
CREATE INDEX "cities_by_popularity" ON "app"."cities" USING btree ("popularity" DESC NULLS FIRST,"population" DESC NULLS FIRST,"name","key");
