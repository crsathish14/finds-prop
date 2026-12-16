import { connection } from "next/server";
import { handleMatchEmails } from "@/features/ai-chat";

/**
 * Called once a day by the database's scheduled job (`arm_match_emails`) to email remembered buyers who opted in the
 * homes and projects listed since the day before that match (ADR-250). It answers only to the job's token; see
 * `features/ai-chat/match-emails/service.ts`.
 */
export async function POST(request: Request) {
  await connection();
  return handleMatchEmails(request);
}
