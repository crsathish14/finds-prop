import { connection } from "next/server";
import { handleGoogleLeadWebhook } from "@/features/leads";

/**
 * Google Ads lead forms send each new lead here (ADR-229 part B). It answers only to the form's webhook key; the lead
 * waits in the admin's Lead inbox until the admin sends it to the builder. See `features/leads/google-webhook.ts`.
 */
export async function POST(request: Request) {
  await connection();
  return handleGoogleLeadWebhook(request);
}
