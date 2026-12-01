import { connection } from "next/server";
import { handleMetaLeadVerify, handleMetaLeadWebhook } from "@/features/leads";

/**
 * Meta Lead Ads webhook (ADR-229 part B). GET is Meta's one-time check with the verify token; POST carries signed
 * lead notices, read from the Graph API and put in the admin's Lead inbox. See `features/leads/meta-webhook.ts`.
 */
export async function GET(request: Request) {
  await connection();
  return handleMetaLeadVerify(request);
}

export async function POST(request: Request) {
  await connection();
  return handleMetaLeadWebhook(request);
}
