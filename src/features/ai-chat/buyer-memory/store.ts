import "server-only";
import { z } from "zod";
import { PROPERTY_TYPES } from "@/config/search-options";
import { createServerSupabase } from "@/server/supabase/server";
import type { Database } from "@/types/database.types";
import { BUYER_STATUSES, MOVE_IN_TIMES, type BuyerMemory, type BuyerMemoryUpdate } from "./needs";

/**
 * The buyer memory store (ADR-249), as the signed-in customer: their own session, so the database's row rules apply
 * and every function acts on `auth.uid()`. No id is ever sent: a customer can read, change or forget only their own row.
 * The service role is not used.
 */
export interface BuyerMemoryStore {
  /** The customer's row, or null when there is none. */
  read(): Promise<BuyerMemory | null>;
  /** Their answer to the question in the chat, from the button they pressed. */
  answer(remember: boolean): Promise<void>;
  /** Keeps what a message learned; false (and nothing kept) without consent. */
  learn(update: BuyerMemoryUpdate): Promise<boolean>;
  /** Deletes the row; false when there was none. */
  forget(): Promise<boolean>;
}

const COLUMNS =
  "areas, city, kinds, bedrooms, budget_min, budget_max, deal, status, move_in, note, liked, liked_kinds, skipped, consented_at, declined_at, email_matches, match_emails_declined_at, match_emails_no_email_shown_at";

const kindsSchema = z.array(z.string()).transform((kinds) =>
  kinds.flatMap((kind) => {
    const known = PROPERTY_TYPES.find((type) => type === kind);
    return known === undefined ? [] : [known];
  }),
);

/** A known value of a list, or null: a value the database would never hold is read as none. */
const oneOf = <Value extends string>(list: readonly Value[]) =>
  z
    .string()
    .nullable()
    .transform((value) => list.find((item) => item === value) ?? null);

const rowSchema = z.object({
  areas: z.array(z.string()),
  city: z.string().nullable(),
  kinds: kindsSchema,
  bedrooms: z.number().nullable(),
  budget_min: z.number().nullable(),
  budget_max: z.number().nullable(),
  deal: oneOf(["sale", "rent"] as const),
  status: oneOf(BUYER_STATUSES),
  move_in: oneOf(MOVE_IN_TIMES),
  note: z.string().nullable(),
  liked: z.array(z.string()),
  liked_kinds: kindsSchema,
  skipped: z.array(z.string()),
  consented_at: z.string().nullable(),
  declined_at: z.string().nullable(),
  email_matches: z.boolean().optional(),
  match_emails_declined_at: z.string().nullable().optional(),
  match_emails_no_email_shown_at: z.string().nullable().optional(),
});

export function memoryFromRow(row: unknown): BuyerMemory | null {
  const parsed = rowSchema.safeParse(row);
  if (!parsed.success) return null;
  const data = parsed.data;
  return {
    needs: {
      areas: data.areas,
      city: data.city,
      kinds: data.kinds,
      bedrooms: data.bedrooms,
      budgetMin: data.budget_min,
      budgetMax: data.budget_max,
      deal: data.deal,
      status: data.status,
      moveIn: data.move_in,
      note: data.note,
    },
    liked: data.liked,
    likedKinds: data.liked_kinds,
    skipped: data.skipped,
    consentedAt: data.consented_at,
    declinedAt: data.declined_at,
    emails: {
      on: data.email_matches === true,
      declinedAt: data.match_emails_declined_at ?? null,
      noEmailShown: typeof data.match_emails_no_email_shown_at === "string",
    },
  };
}

type LearnArguments = Database["public"]["Functions"]["buyer_memory_learn"]["Args"];

/** The arguments of `buyer_memory_learn`: only what this message learned; the rest is left to its defaults. */
export function learnArguments(update: BuyerMemoryUpdate): LearnArguments {
  const needs = update.needs ?? {};
  const args: LearnArguments = {};
  if (needs.areas !== undefined && needs.areas.length > 0) args.p_areas = [...needs.areas];
  if (needs.city !== undefined && needs.city !== null) args.p_city = needs.city;
  if (needs.kinds !== undefined && needs.kinds.length > 0) args.p_kinds = [...needs.kinds];
  if (needs.bedrooms !== undefined && needs.bedrooms !== null) args.p_bedrooms = needs.bedrooms;
  // A budget is kept as a pair, so a new search with only a maximum clears an old minimum.
  if (needs.budgetMin !== undefined && needs.budgetMin !== null)
    args.p_budget_min = needs.budgetMin;
  if (needs.budgetMax !== undefined && needs.budgetMax !== null)
    args.p_budget_max = needs.budgetMax;
  if (needs.deal !== undefined && needs.deal !== null) args.p_deal = needs.deal;
  if (needs.status !== undefined && needs.status !== null) args.p_status = needs.status;
  if (needs.moveIn !== undefined && needs.moveIn !== null) args.p_move_in = needs.moveIn;
  if (needs.note !== undefined && needs.note !== null) args.p_note = needs.note;
  if (update.liked !== undefined && update.liked.length > 0) args.p_liked = [...update.liked];
  if (update.likedKinds !== undefined && update.likedKinds.length > 0) {
    args.p_liked_kinds = [...update.likedKinds];
  }
  if (update.skipped !== undefined && update.skipped.length > 0)
    args.p_skipped = [...update.skipped];
  return args;
}

export async function buyerMemoryStore(): Promise<BuyerMemoryStore> {
  const supabase = await createServerSupabase();
  return {
    async read() {
      const { data, error } = await supabase
        .from("customer_search_needs")
        .select(COLUMNS)
        .maybeSingle();
      if (error) throw error;
      return data === null ? null : memoryFromRow(data);
    },
    async answer(remember) {
      const { error } = await supabase.rpc("buyer_memory_answer", { p_remember: remember });
      if (error) throw error;
    },
    async learn(update) {
      const { data, error } = await supabase.rpc("buyer_memory_learn", learnArguments(update));
      if (error) throw error;
      return data === true;
    },
    async forget() {
      const { data, error } = await supabase.rpc("buyer_memory_forget");
      if (error) throw error;
      return data === true;
    },
  };
}
