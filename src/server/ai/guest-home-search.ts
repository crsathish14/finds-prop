import "server-only";
import type { Database } from "@/types/database.types";
import { createAdminSupabase } from "../supabase/admin.server";

type GuestSearchArgs = Database["public"]["Functions"]["guest_search_properties"]["Args"];

/** The most homes one guest search gives, however many the caller asks for (the database holds the same cap). */
export const GUEST_HOMES_MAX = 10;

/**
 * The homes the assistant may show a guest: a visitor who is not signed in, inside the 2-chat guest limit (ADR-171, owner
 * decision of 23 Nov 2026). It uses the service-role client, so it is allow-listed on its own (R-BE-07) and used for this
 * one call only. It calls `guest_search_properties()`, which only the service role may run, so a browser holding the
 * public key cannot reach it around the endpoint's rate limits. It gives the search's own public card columns, at most
 * ten homes at a time, and nothing about projects. Its caller is the chat endpoint's search tool, which runs only after the
 * endpoint's limits have passed; nothing here takes the id of a person.
 */
export async function guestSearchHomes(args: GuestSearchArgs) {
  const limit = Math.min(Math.max(args.p_limit ?? GUEST_HOMES_MAX, 1), GUEST_HOMES_MAX);
  return createAdminSupabase().rpc("guest_search_properties", { ...args, p_limit: limit });
}

/**
 * The live projects a guest's chat search may list (owner, 29 Nov 2026: guests see projects in the chat too). The
 * database keeps `live_project_list()` closed to the public key (the login wall); the service role may run it, and only
 * here, after the chat endpoint's limits have passed. It gives what it gives a signed-in visitor: approved, published
 * projects of active builders, the list's own visitor columns, at most `limit`. A project's own page and its full
 * details (the developer's phone) still need sign-in. Nothing here takes the id of a person.
 */
export async function guestProjectList(limit: number, cityKey: string | null) {
  return createAdminSupabase().rpc(
    "live_project_list",
    cityKey === null ? { p_limit: limit } : { p_limit: limit, p_city: cityKey },
  );
}

/**
 * The kind, amenities, listing day, area range and position of the given live projects, for the same guest search's
 * ranking (the columns a signed-in visitor may read). Only approved and published projects answer, so a slug of
 * anything else gives nothing. The position stays on the server: the model is never told where a project is.
 */
export async function guestProjectExtras(slugs: readonly string[]) {
  return createAdminSupabase()
    .from("projects")
    .select(
      "slug, amenities, created_at, area_min_sqft, area_max_sqft, project_type, property_type, latitude, longitude",
    )
    .in("slug", [...slugs])
    .eq("moderation", "approved")
    .eq("published", true);
}
