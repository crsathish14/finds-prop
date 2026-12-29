import "server-only";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import type { ProblemFilters, UsageFilters } from "./schemas";
import { toProblemViews, toUsageViews, type AiProblemView, type AiUsageView } from "./view";

/** The saved problem reports, newest first, as the signed-in super admin (the database function refuses anyone else). */
export async function getAiProblems(filters: ProblemFilters): Promise<AiProblemView[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("admin_ai_problem_reports", {
    p_include_resolved: filters.state === "all",
  });
  if (error) {
    logger.error("ai problem reports could not be read", { errorCode: error.code });
    throw error;
  }
  return toProblemViews(data);
}

/** Who used the builder AI in the window, most calls first, as the signed-in super admin. */
export async function getAiUsage(filters: UsageFilters): Promise<AiUsageView[]> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("admin_builder_ai_usage", { p_hours: filters.hours });
  if (error) {
    logger.error("ai usage could not be read", { errorCode: error.code });
    throw error;
  }
  return toUsageViews(data);
}
