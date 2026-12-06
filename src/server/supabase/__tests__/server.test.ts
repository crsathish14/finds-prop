import { beforeEach, describe, expect, it, vi } from "vitest";

const connection = vi.fn();
vi.mock("next/server", () => ({ connection: () => connection() as Promise<void> }));
let incomingCookies: { name: string; value: string }[] = [];
vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ getAll: () => incomingCookies, set: () => undefined }),
  headers: () => Promise.resolve(new Headers()),
}));
const createServerClient = vi.fn();
vi.mock("@supabase/ssr", () => ({
  createServerClient: (...args: unknown[]) => createServerClient(...args) as unknown,
}));

async function load() {
  return await import("@/server/supabase/server");
}

describe("UT-server-client: the session cookie", () => {
  it("knows the Supabase session cookie, whole or in parts, and nothing else", async () => {
    const { hasSessionCookie } = await load();
    expect(hasSessionCookie(["sb-abcdefgh-auth-token"])).toBe(true);
    expect(
      hasSessionCookie(["theme", "sb-abcdefgh-auth-token.0", "sb-abcdefgh-auth-token.1"]),
    ).toBe(true);
    expect(hasSessionCookie([])).toBe(false);
    expect(hasSessionCookie(["theme", "NEXT_LOCALE"])).toBe(false);
    expect(hasSessionCookie(["sb-abcdefgh-auth-token-code-verifier"])).toBe(false);
  });
});

describe("UT-server-client: the clock is read only at request time", () => {
  beforeEach(() => {
    connection.mockReset().mockResolvedValue(undefined);
    createServerClient.mockReset().mockReturnValue({});
    incomingCookies = [];
  });

  it("waits for the request before making a client for a signed-in visitor", async () => {
    incomingCookies = [{ name: "sb-abcdefgh-auth-token", value: "a-fake-session" }];
    const { createServerSupabase } = await load();
    await createServerSupabase();
    expect(connection).toHaveBeenCalledTimes(1);
    expect(connection.mock.invocationCallOrder[0]).toBeLessThan(
      createServerClient.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("does not wait for a signed-out visitor, whose client never reads the clock", async () => {
    incomingCookies = [{ name: "NEXT_LOCALE", value: "en" }];
    const { createServerSupabase } = await load();
    await createServerSupabase();
    expect(connection).not.toHaveBeenCalled();
    expect(createServerClient).toHaveBeenCalledTimes(1);
  });
});
