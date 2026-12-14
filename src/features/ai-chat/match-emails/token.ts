import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The one-click stop link of a match email (ADR-250): `<customer id>.<signature>`, where the signature is an HMAC-SHA256
 * of the id under the server's secret (`RATE_LIMIT_HMAC_SECRET`) with a label of its own, so this use of the secret is
 * kept apart from the chat state, the proposals and the visitor hash. It never expires: a stop link should always stop.
 * It holds nothing but the random account id, and it can only ever turn the emails off.
 */

const LABEL = "findsprop.match-emails.stop.v1";
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SIGNATURE = /^[A-Za-z0-9_-]{43}$/;
/** The longest token read; anything longer is no token. */
export const STOP_TOKEN_MAX_CHARACTERS = 80;

function signatureOf(userId: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(`${LABEL}\n${userId}`).digest();
}

/** The token for a customer's stop link. The id must be a lower-case UUID, as the database gives it. */
export function signStopToken(userId: string, secret: string): string {
  if (!ID.test(userId)) throw new Error("The stop link needs an account id");
  return `${userId}.${signatureOf(userId, secret).toString("base64url")}`;
}

/** The customer id a token was signed for, or null. Compared in constant time; never throws. */
export function readStopToken(token: unknown, secret: string | undefined): string | null {
  if (secret === undefined || typeof token !== "string") return null;
  if (token.length > STOP_TOKEN_MAX_CHARACTERS) return null;
  const parts = token.split(".");
  const [userId, signature] = parts;
  if (parts.length !== 2 || userId === undefined || signature === undefined) return null;
  if (!ID.test(userId) || !SIGNATURE.test(signature)) return null;
  const given = Buffer.from(signature, "base64url");
  const expected = signatureOf(userId, secret);
  if (given.length !== expected.length) return null;
  return timingSafeEqual(given, expected) ? userId : null;
}
