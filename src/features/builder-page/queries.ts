import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { z } from "zod";
import { parseProjectListItems, type ProjectListItem } from "@/features/projects";
import { listingRowSchema, type ListingRow } from "@/features/search";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { logger } from "@/server/logger";
import { createPublicSupabase } from "@/server/supabase/public";
import { builderRowSchema, type BuilderView } from "./schemas";
import { yearsInBusiness } from "./view";

/** How many homes and how many projects a builder's page shows (the same as an agent's page). */
export const BUILDER_LISTINGS_MAX = 6;

const MS_PER_DAY = 86_400_000;

/**
 * One builder's page data, or null when the id is no active builder (an agent, a builder switched off, anything else) or the
 * read failed (logged by its code only). One read of `public_builders()` as an anonymous visitor: name, tagline, picture,
 * website, year started, projects delivered, live listing count and the commonest localities; never a phone or an email.
 * The year is read here, inside the cached read: the current time cannot be read while a page is prerendered, and a cached
 * value is allowed to hold it. Cached for minutes and refreshed with the listings and the projects.
 */
export async function getBuilder(id: string): Promise<BuilderView | null> {
  "use cache";
  cacheTag(CACHE_TAGS.listings, CACHE_TAGS.homeProjects);
  cacheLife("minutes");
  const { data, error } = await createPublicSupabase().rpc("public_builders", { p_id: id });
  if (error) {
    logger.error("a builder could not be read", { errorCode: error.code });
    return null;
  }
  const rows: unknown[] = Array.isArray(data) ? data : [];
  const parsed = builderRowSchema.safeParse(rows[0]);
  if (!parsed.success) {
    if (rows.length > 0) logger.warn("a builder skipped, it does not match the expected shape", {});
    return null;
  }
  return {
    ...parsed.data,
    years: yearsInBusiness(parsed.data.established_year, new Date().getFullYear()),
  };
}

/** What a builder's page shows of their listings: up to six homes and six projects, as the cards take them. */
export type BuilderListings = { homes: ListingRow[]; projects: ProjectListItem[] };

const listingsSchema = z.object({ homes: z.array(z.unknown()), projects: z.array(z.unknown()) });

/**
 * One builder's newest approved homes and live projects through `builder_listings()` as an anonymous visitor: six of each at
 * most, a small fixed set that gives no phone or email. Cached for minutes and refreshed with the listings and the projects.
 * A failed read is logged by its code only and gives no listings, so the page still shows the builder.
 */
export async function getBuilderListings(id: string): Promise<BuilderListings> {
  "use cache";
  cacheTag(CACHE_TAGS.listings, CACHE_TAGS.projects);
  cacheLife("minutes");
  const none: BuilderListings = { homes: [], projects: [] };
  const { data, error } = await createPublicSupabase().rpc("builder_listings", { p_id: id });
  if (error) {
    logger.error("a builder's listings could not be read", { errorCode: error.code });
    return none;
  }
  const document = listingsSchema.safeParse(data);
  if (!document.success) return none;
  const now = Date.now();
  const homes: ListingRow[] = [];
  let skipped = 0;
  for (const row of document.data.homes) {
    const parsed = listingRowSchema.safeParse(row);
    if (!parsed.success) {
      skipped += 1;
      continue;
    }
    const published = parsed.data.published_at ? Date.parse(parsed.data.published_at) : Number.NaN;
    homes.push({
      ...parsed.data,
      ageDays: Number.isNaN(published) ? null : Math.floor((now - published) / MS_PER_DAY),
    });
  }
  if (skipped > 0) {
    logger.warn("a builder's homes skipped, they do not match the expected shape", { skipped });
  }
  return {
    homes: homes.slice(0, BUILDER_LISTINGS_MAX),
    projects: parseProjectListItems(document.data.projects, "builder").slice(
      0,
      BUILDER_LISTINGS_MAX,
    ),
  };
}
