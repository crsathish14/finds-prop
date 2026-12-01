import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compares a secret a caller sent with ours without leaking, through the length or the first difference, how close a
 * guess was (R-BE-13). Both sides are hashed first so they always have the same length. An empty value never matches.
 */
export function sameSecret(provided: string, expected: string): boolean {
  if (provided.length === 0 || expected.length === 0) return false;
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}
