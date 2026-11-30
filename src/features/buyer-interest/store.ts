import "server-only";
import { ActionError } from "@/server/actions/normalise-error";
import { createServerSupabase } from "@/server/supabase/server";
import { interestNoticeSchema } from "./schemas";
import type { NoticeStore } from "./service";

/** Postgres's "no data found", which the notice functions raise for a home with no notice shown. */
const NOT_FOUND_CODE = "P0002";

/**
 * The notice and the setting, as the signed-in customer (their own session: the database takes who is asking from
 * `auth.uid()`, never from here). The rules are in the database functions (ADR-226).
 */
export async function noticeStore(): Promise<NoticeStore> {
  const supabase = await createServerSupabase();
  return {
    async next(skip) {
      const { data, error } = await supabase.rpc("next_interest_notice", { p_skip: [...skip] });
      if (error) throw error;
      const parsed = interestNoticeSchema.safeParse(data?.[0]);
      return parsed.success ? parsed.data : null;
    },
    async answer(input) {
      const { error } = await supabase.rpc("answer_interest_notice", {
        p_kind: input.kind,
        p_key: input.key,
        p_answer: input.answer,
      });
      if (error?.code === NOT_FOUND_CODE) throw new ActionError("NOT_FOUND", "No notice to answer");
      if (error) throw error;
    },
    async setContact(on) {
      const { data, error } = await supabase.rpc("set_builder_contact", { p_on: on });
      if (error) throw error;
      return data;
    },
  };
}
