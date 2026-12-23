import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { logger } from "@/server/logger";
import { createPublicSupabase } from "@/server/supabase/public";
import { withDefaultCity, type CityOption } from "./list";
import { cityNameSchema, cityRowSchema } from "./schemas";

/**
 * The cities that have at least one approved home, most homes first, read as a visitor through
 * `listed_cities()`. The default city is always in the list. A failed read is logged by its code only and
 * leaves just the default city, so the header still works.
 */
export async function getListedCities(): Promise<CityOption[]> {
  "use cache";
  cacheTag(CACHE_TAGS.listings);
  cacheLife("minutes");
  const { data, error } = await createPublicSupabase().rpc("listed_cities");
  if (error) {
    logger.error("the city list could not be read, only the default city is offered", {
      errorCode: error.code,
    });
    return withDefaultCity([]);
  }
  const cities: CityOption[] = [];
  for (const row of data ?? []) {
    const parsed = cityRowSchema.safeParse(row);
    if (parsed.success) {
      cities.push({
        key: parsed.data.key,
        name: parsed.data.name,
        count: parsed.data.listing_count,
      });
    }
  }
  return withDefaultCity(cities);
}

/**
 * One city by its key, from the whole `cities` table (not only the cities with approved homes), or null when there is
 * no such city. A city key written in a link (the results page's `city`, a blog article's city) is checked here, so a
 * made-up key never reaches the search. Read as a visitor; a failed read is logged by its code and answers null.
 */
export async function getCityByKey(key: string): Promise<{ key: string; name: string } | null> {
  "use cache";
  cacheTag(CACHE_TAGS.listings);
  cacheLife("minutes");
  const { data, error } = await createPublicSupabase()
    .from("cities")
    .select("key, name")
    .eq("key", key)
    .maybeSingle();
  if (error) {
    logger.error("a city could not be read", { errorCode: error.code });
    return null;
  }
  const parsed = cityNameSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
