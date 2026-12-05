import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { publicEnv } from "@/lib/public-env";
import type { Database } from "@/types/database.types";
import { readRequestId, requestIdHeaders } from "../request-id";

/** The Supabase session cookie, whole (`sb-<project>-auth-token`) or split in parts (`….0`, `….1`). */
const SESSION_COOKIE = /^sb-.+-auth-token(\.\d+)?$/;

/** Whether the request carries a Supabase session: only then does the auth client read the clock. */
export function hasSessionCookie(names: readonly string[]): boolean {
  return names.some((name) => SESSION_COOKIE.test(name));
}

/**
 * Per-request client bound to the caller's cookies and the publishable key, so Row Level
 * Security applies as that user. The session is refreshed only in proxy.ts (ADR-008): this
 * client never refreshes, so cookie writes from a Server Component are ignored. It sends the
 * request's x-request-id to Supabase so audit entries can name the request.
 *
 * As soon as it is made, the client's auth part loads the stored session in the background and,
 * when there is one, compares its expiry with `Date.now()`. With Cache Components and partial
 * prefetching, reading the clock before the request's dynamic stage is logged as an error
 * ("unstable value `Date.now()` while prerendering") on every signed-in page view. So a request
 * that carries a session waits for `connection()` first; a signed-out one, which never reads the
 * clock, is left as it was.
 */
export async function createServerSupabase() {
  const cookieStore = await cookies();
  const requestId = readRequestId(await headers());
  if (hasSessionCookie(cookieStore.getAll().map((cookie) => cookie.name))) await connection();
  return createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      global: { headers: requestIdHeaders(requestId) },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
          } catch {
            // Called from a Server Component: cookies are read-only there. proxy.ts owns refresh.
          }
        },
      },
    },
  );
}
