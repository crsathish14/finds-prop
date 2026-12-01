import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { GUEST_OWNER } from "../chat/chat-model";

/**
 * The owner tag of a chat (AI-BUG-003): who the conversation kept in the browser tab belongs to. A guest's tag is
 * `GUEST_OWNER`; an account's is an HMAC-SHA256 of its id with the server-only secret the chat already signs with
 * (`RATE_LIMIT_HMAC_SECRET`), under its own label, cut to 22 base64url characters (132 bits). The browser cannot turn
 * it back into the account and cannot make one for another account; the same account always gets the same tag, so its
 * chat survives a reload. The page hands it to the chat island, and the endpoint signs the requirements state with it
 * (`chat-state.ts`), so a state made for one account is not read for another.
 */

/** The label the tag's HMAC starts with: it keeps this use of the secret apart from every other. */
const OWNER_LABEL = "findsprop.ai-chat.owner.v1";
const TAG_CHARACTERS = 22;

/**
 * The tag for a signed-in account, or `GUEST_OWNER` for a visitor. Without the secret it cannot be made, and a random
 * tag is given instead: it matches nothing the tab kept, so a chat is never shown to the wrong person (it is simply not
 * kept across pages while signed in).
 */
export function chatOwnerTag(userId: string | null): string {
  if (userId === null) return GUEST_OWNER;
  const secret = env.RATE_LIMIT_HMAC_SECRET;
  if (secret === undefined) {
    logger.error("ai chat owner tag could not be made, the secret is not set");
    return randomBytes(16).toString("base64url").slice(0, TAG_CHARACTERS);
  }
  return createHmac("sha256", secret)
    .update(`${OWNER_LABEL}.${userId}`)
    .digest("base64url")
    .slice(0, TAG_CHARACTERS);
}
