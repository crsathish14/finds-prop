import "server-only";
import { env, type ServerEnv } from "@/server/env";

/**
 * Every switch the match emails need (ADR-250): the step's own (`FLAG_AI_MATCH_EMAILS`), the buyer memory it builds on
 * (`FLAG_AI_BUYER_MEMORY`, ADR-249) and customer email (`FLAG_CUSTOMER_EMAIL`, without which no customer is asked for an
 * email). With any of them off nothing is offered and the nightly job sends nothing; a stop link still works.
 */
export function matchEmailsEnabled(
  settings: Pick<
    ServerEnv,
    "FLAG_AI_MATCH_EMAILS" | "FLAG_AI_BUYER_MEMORY" | "FLAG_CUSTOMER_EMAIL"
  > = env,
): boolean {
  return (
    settings.FLAG_AI_MATCH_EMAILS && settings.FLAG_AI_BUYER_MEMORY && settings.FLAG_CUSTOMER_EMAIL
  );
}
