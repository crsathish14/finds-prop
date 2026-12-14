import { connection } from "next/server";
import { handleStopMatchEmails } from "@/features/ai-chat";

/**
 * The one-click stop link of a match email (ADR-250): GET from the link in the email, POST from the mail app's own
 * Unsubscribe (RFC 8058). Only the signed token in the address is read; see `features/ai-chat/match-emails/service.ts`.
 */
export async function GET(request: Request) {
  await connection();
  return handleStopMatchEmails(request);
}

export async function POST(request: Request) {
  await connection();
  return handleStopMatchEmails(request);
}
