import "server-only";
import { connection } from "next/server";
import { z } from "zod";
import { logger } from "@/server/logger";
import { createServerSupabase } from "@/server/supabase/server";

const daySchema = z.object({
  day: z.string(),
  chats: z.coerce.number(),
  messages: z.coerce.number(),
  failed: z.coerce.number(),
  enquiries: z.coerce.number(),
  siteVisits: z.coerce.number(),
});

const noMatchFiltersSchema = z.object({
  tool: z.string(),
  locality: z.string().optional(),
  city: z.string().optional(),
  bhk: z.number().optional(),
  maxPrice: z.number().optional(),
  listingType: z.string().optional(),
  propertyType: z.string().optional(),
  status: z.string().optional(),
});

const measuresSchema = z.object({
  days: z.array(daySchema),
  chats: z.object({
    count: z.coerce.number(),
    averageMessages: z.coerce.number(),
    averageMinutes: z.coerce.number(),
  }),
  topics: z.array(z.object({ topic: z.string(), messages: z.coerce.number() })),
  noMatches: z.array(z.object({ filters: noMatchFiltersSchema, times: z.coerce.number() })),
});

export type ChatMeasures = z.infer<typeof measuresSchema>;
export type NoMatchRow = ChatMeasures["noMatches"][number];

/**
 * The AI chat's measures for the last 30 days (owner, 29 Nov 2026, AI upgrade piece E), read as the signed-in super
 * admin through `admin_ai_chat_measures()`, which refuses anyone else. Never cached. A failed or unexpected read is
 * logged by its code and thrown, so the page shows its error state instead of zeros.
 */
export async function getChatMeasures(): Promise<ChatMeasures> {
  await connection();
  const supabase = await createServerSupabase();
  const { data, error } = await supabase.rpc("admin_ai_chat_measures");
  if (error) {
    logger.error("the AI chat measures could not be read", { errorCode: error.code });
    throw error;
  }
  const parsed = measuresSchema.safeParse(data);
  if (!parsed.success) {
    logger.error("the AI chat measures had an unexpected shape");
    throw new Error("The AI chat measures had an unexpected shape");
  }
  return parsed.data;
}
