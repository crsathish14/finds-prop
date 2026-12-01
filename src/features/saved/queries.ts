import "server-only";
import { z } from "zod";
import { getProject, type ProjectData } from "@/features/projects";
import { getProperty, type PropertyData } from "@/features/property";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";

/** How many saved homes and projects the dashboard reads, together; the newest first. */
export const SAVED_LIMIT = 60;

/** One saved item: a home by its short id or a project by its slug (ADR-227), and when it was saved. */
export type SavedRef = { kind: "home" | "project"; key: string; savedAt: string };

/** One saved item as the Saved tab draws it; `id` is unique in the list (a slug could look like a short id). */
export type SavedListing =
  | { kind: "home"; id: string; home: PropertyData }
  | { kind: "project"; id: string; project: ProjectData };

const savedHomeRowSchema = z.object({
  created_at: z.string(),
  properties: z.object({ short_id: z.string() }),
});

const savedProjectRowSchema = z.object({
  created_at: z.string(),
  projects: z.object({ slug: z.string() }),
});

/**
 * The visitor's saved homes and projects that they can still see, newest saved first, at most `SAVED_LIMIT` in all.
 * The inner joins drop an item the database no longer shows (a home sold, rented or withdrawn; a project taken
 * down), so it leaves the list without a word, as the sold-homes rule asks. A failed read throws: the error page
 * shows it.
 */
export async function savedRefs(): Promise<SavedRef[]> {
  const supabase = await createServerSupabase();
  const [homes, projects] = await Promise.all([
    supabase
      .from("saved_properties")
      .select("created_at, properties!inner(short_id)")
      .order("created_at", { ascending: false })
      .limit(SAVED_LIMIT),
    supabase
      .from("saved_projects")
      .select("created_at, projects!inner(slug)")
      .order("created_at", { ascending: false })
      .limit(SAVED_LIMIT),
  ]);
  if (homes.error) {
    logger.error("saved homes could not be read", { errorCode: homes.error.code });
    throw homes.error;
  }
  if (projects.error) {
    logger.error("saved projects could not be read", { errorCode: projects.error.code });
    throw projects.error;
  }
  const refs: SavedRef[] = [];
  for (const row of homes.data ?? []) {
    const parsed = savedHomeRowSchema.safeParse(row);
    if (parsed.success) {
      refs.push({
        kind: "home",
        key: parsed.data.properties.short_id,
        savedAt: parsed.data.created_at,
      });
    }
  }
  for (const row of projects.data ?? []) {
    const parsed = savedProjectRowSchema.safeParse(row);
    if (parsed.success) {
      refs.push({
        kind: "project",
        key: parsed.data.projects.slug,
        savedAt: parsed.data.created_at,
      });
    }
  }
  refs.sort((first, second) => Date.parse(second.savedAt) - Date.parse(first.savedAt));
  return refs.slice(0, SAVED_LIMIT);
}

/** Which homes (short ids) and projects (slugs) the visitor saved, for the hearts. */
export async function savedKeys(): Promise<{ shortIds: string[]; projectSlugs: string[] }> {
  const refs = await savedRefs();
  return {
    shortIds: refs.filter((ref) => ref.kind === "home").map((ref) => ref.key),
    projectSlugs: refs.filter((ref) => ref.kind === "project").map((ref) => ref.key),
  };
}

/**
 * The homes and projects the visitor saved, newest saved first, as the public pages read them (public only, cached
 * like any home or project). One the public read no longer finds is left out.
 */
export async function savedListings(): Promise<SavedListing[]> {
  const refs = await savedRefs();
  const results = await Promise.all(
    refs.map(async (ref): Promise<SavedListing | null> => {
      if (ref.kind === "home") {
        const result = await getProperty(ref.key);
        return result.status === "found"
          ? { kind: "home", id: `home:${ref.key}`, home: result.property }
          : null;
      }
      const result = await getProject(ref.key);
      return result.status === "found"
        ? { kind: "project", id: `project:${ref.key}`, project: result.project }
        : null;
    }),
  );
  return results.filter((listing): listing is SavedListing => listing !== null);
}

/**
 * How many saved homes and projects the visitor can still see (the number on the Saved tab), counted the way the
 * list is read: through the inner joins, so an item the database no longer shows is not counted. A failed read
 * throws.
 */
export async function countSavedHomes(): Promise<number> {
  const supabase = await createServerSupabase();
  const [homes, projects] = await Promise.all([
    supabase
      .from("saved_properties")
      .select("properties!inner(short_id)", { count: "exact", head: true }),
    supabase.from("saved_projects").select("projects!inner(slug)", { count: "exact", head: true }),
  ]);
  if (homes.error) {
    logger.error("saved homes could not be counted", { errorCode: homes.error.code });
    throw homes.error;
  }
  if (projects.error) {
    logger.error("saved projects could not be counted", { errorCode: projects.error.code });
    throw projects.error;
  }
  return (homes.count ?? 0) + (projects.count ?? 0);
}
