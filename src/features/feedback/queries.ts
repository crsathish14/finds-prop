import "server-only";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";
import { FEEDBACK_PAGE_SIZE } from "./constants";
import type { FeedbackFilters } from "./schemas";
import {
  toFeedbackViews,
  toMyFeedbackViews,
  type FeedbackCounts,
  type FeedbackPage,
  type MyFeedbackView,
} from "./view";

/**
 * The signed-in builder's own messages, newest 20 first, with whether each was reviewed (the database function returns
 * only the caller's own). Null when the read fails, so the page still lets them send a message.
 */
export async function getMyFeedback(): Promise<MyFeedbackView[] | null> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("my_builder_feedback");
  if (error) {
    logger.error("own feedback could not be read", { errorCode: error.code });
    return null;
  }
  return toMyFeedbackViews(data);
}

/** One page of feedback, newest first, as the signed-in super admin (the database function returns nothing to anyone else). */
export async function getFeedbackPage(filters: FeedbackFilters): Promise<FeedbackPage> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("admin_feedback_list", {
    p_state: filters.state,
    p_limit: FEEDBACK_PAGE_SIZE,
    p_offset: (filters.page - 1) * FEEDBACK_PAGE_SIZE,
  });
  if (error) {
    logger.error("admin feedback could not be read", { errorCode: error.code });
    throw error;
  }
  const total = Number(data[0]?.total_count ?? 0);
  return {
    items: toFeedbackViews(data),
    state: filters.state,
    page: filters.page,
    pageCount: Math.max(1, Math.ceil(total / FEEDBACK_PAGE_SIZE)),
    total,
  };
}

/** How many messages there are and how many are not reviewed. */
export async function getFeedbackCounts(): Promise<FeedbackCounts> {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("admin_feedback_counts");
  if (error) {
    logger.error("admin feedback counts could not be read", { errorCode: error.code });
    throw error;
  }
  const row = data[0];
  return { total: Number(row?.total ?? 0), notReviewed: Number(row?.not_reviewed ?? 0) };
}
