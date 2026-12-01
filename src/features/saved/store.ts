import "server-only";
import { createServerSupabase } from "@/server/supabase/server";
import type { SavedProjectStore, SavedStore } from "./service";

/**
 * The saving store, as the signed-in visitor (their own session, so the database's row rules apply:
 * a visitor writes only their own saved rows, and only for a home they can see). The user id is set by
 * the database from the session, never sent by the browser.
 */
export async function savedStore(): Promise<SavedStore> {
  const supabase = await createServerSupabase();
  return {
    async findVisibleHome(shortId) {
      const { data, error } = await supabase
        .from("properties")
        .select("id")
        .eq("short_id", shortId)
        .maybeSingle();
      if (error) throw error;
      return data?.id ?? null;
    },
    async insertSaved(propertyId) {
      const { error } = await supabase.from("saved_properties").insert({ property_id: propertyId });
      if (error) throw error;
    },
    async deleteSaved(propertyId) {
      const { error } = await supabase
        .from("saved_properties")
        .delete()
        .eq("property_id", propertyId);
      if (error) throw error;
    },
  };
}

/**
 * The project saving store (ADR-227), as the signed-in visitor. A signed-in builder can read their own projects that
 * are not live yet, so "visible" is asked of the database's own `project_is_live()`, the rule the insert checks too.
 */
export async function savedProjectStore(): Promise<SavedProjectStore> {
  const supabase = await createServerSupabase();
  return {
    async findVisibleProject(slug) {
      const { data, error } = await supabase
        .from("projects")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const live = await supabase.rpc("project_is_live", { target_project: data.id });
      if (live.error) throw live.error;
      return live.data === true ? data.id : null;
    },
    async insertSavedProject(projectId) {
      const { error } = await supabase.from("saved_projects").insert({ project_id: projectId });
      if (error) throw error;
    },
    async deleteSavedProject(projectId) {
      const { error } = await supabase.from("saved_projects").delete().eq("project_id", projectId);
      if (error) throw error;
    },
  };
}
