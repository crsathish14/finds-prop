import "server-only";
import { ActionError } from "@/server/actions/normalise-error";
import { hitKeyedRateLimit } from "@/server/rate-limit/rate-limit";
import { createServerSupabase } from "@/server/supabase/server";
import type { Json } from "@/types/database.types";
import { reportPayload, type ChatDeps } from "./ai-chat-service";
import type { ReportProblemInput } from "./ai-chat-schema";
import { realFillDeps } from "./ai-fill-service";

/**
 * The real outside world of the builder's AI chat (ADR-259): the block and the report go through the signed-in person's
 * own session and the database functions (which check who they are), and the two call counts use the rate limiter
 * under keys of our own (the person, and the person with the chat). The service role is not used.
 */
export const realChatDeps: ChatDeps = {
  ...realFillDeps,
  async blocked() {
    const client = await createServerSupabase();
    const { data, error } = await client.rpc("my_ai_blocked");
    if (error) throw new Error("the builder AI block could not be read");
    return data === true;
  },
  takeChatCall: (userId, chatId, requestId) =>
    hitKeyedRateLimit({
      scope: "builder_ai_chat_turns",
      key: `${userId}:${chatId}`,
      requestId,
    }),
  takeDayCall: (userId, requestId) =>
    hitKeyedRateLimit({ scope: "builder_ai_chat_day", key: userId, requestId }),
};

/** Saves the builder's report through `report_ai_problem` (it checks the person, masks and cuts). Returns the report's id. */
export async function saveReport(input: ReportProblemInput): Promise<string> {
  const payload = reportPayload(input);
  const client = await createServerSupabase();
  const { data, error } = await client.rpc("report_ai_problem", {
    p_chat_id: input.chatId,
    ...(input.projectId === null ? {} : { p_project_id: input.projectId }),
    p_messages: payload.messages as unknown as Json,
    p_filled: payload.filled as unknown as Json,
  });
  if (error) {
    if (error.message.includes("ai_report.too_many")) {
      throw new ActionError("CONFLICT", "Too many saved reports");
    }
    if (error.message.includes("ai_report.not_allowed")) {
      throw new ActionError("FORBIDDEN", "Not allowed to report");
    }
    if (error.message.includes("ai_report.bad_input")) {
      throw new ActionError("VALIDATION", "The report was not accepted");
    }
    throw new Error("the report could not be saved");
  }
  return data;
}

/** Deletes every report the signed-in person has saved, at once. Returns how many. */
export async function deleteMyReports(): Promise<number> {
  const client = await createServerSupabase();
  const { data, error } = await client.rpc("delete_my_ai_problem_reports");
  if (error) throw new Error("the reports could not be deleted");
  return data;
}
