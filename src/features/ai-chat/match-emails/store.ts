import "server-only";
import { createServerSupabase } from "@/server/supabase/server";
import { readEmailsAnswerResult, type EmailsAnswerResult } from "./consent";

/**
 * The chat's side of the match emails (ADR-250), as the signed-in customer: their own session, so the database acts on
 * `auth.uid()` only. The service role is not used here, and no id is ever sent.
 */
export interface MatchEmailsChatStore {
  /** Records the customer's press of one of the two buttons; the database says what it did. */
  answer(on: boolean): Promise<EmailsAnswerResult>;
  /** Whether the customer's account has a confirmed email address. */
  hasVerifiedEmail(): Promise<boolean>;
  /**
   * The chat is about to show the line about adding an email: true the first time ever (it is then kept as shown),
   * false after, so the line shows once ever per customer, even with two chats open.
   */
  claimNoEmailLine(): Promise<boolean>;
}

export async function matchEmailsChatStore(): Promise<MatchEmailsChatStore> {
  const supabase = await createServerSupabase();
  return {
    async answer(on) {
      const { data, error } = await supabase.rpc("buyer_match_emails_answer", { p_on: on });
      if (error) throw error;
      const result = readEmailsAnswerResult(data);
      if (result === null) throw new Error("The database gave an unknown answer");
      return result;
    },
    async hasVerifiedEmail() {
      const { data, error } = await supabase.rpc("has_verified_email");
      if (error) throw error;
      return data === true;
    },
    async claimNoEmailLine() {
      const { data, error } = await supabase.rpc("buyer_match_emails_no_email_shown");
      if (error) throw error;
      return data === true;
    },
  };
}
