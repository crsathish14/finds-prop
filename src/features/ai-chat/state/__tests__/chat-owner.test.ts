import { beforeEach, describe, expect, it, vi } from "vitest";

// AI-BUG-003: the owner tag the chat page hands the island. It must tell accounts apart, stay the same for one
// account, and never carry the account's id. The ids and the secret here are made up.

const settings = vi.hoisted(() => ({
  env: { RATE_LIMIT_HMAC_SECRET: "a-made-up-secret-of-thirty-two-chars!" } as {
    RATE_LIMIT_HMAC_SECRET?: string;
  },
}));
const log = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn() }));
vi.mock("@/server/env", () => ({ env: settings.env }));
vi.mock("@/server/logger", () => ({ logger: log }));

const { chatOwnerTag } = await import("../chat-owner");

const USER_A = "11111111-2222-4333-8444-555555555555";
const USER_B = "99999999-8888-4777-8666-555555555555";

beforeEach(() => {
  settings.env.RATE_LIMIT_HMAC_SECRET = "a-made-up-secret-of-thirty-two-chars!";
  log.error.mockReset();
});

describe("chatOwnerTag", () => {
  it("is 'guest' for a visitor who is not signed in", () => {
    expect(chatOwnerTag(null)).toBe("guest");
  });

  it("is the same for one account and different for another, and never holds the id", () => {
    const tagA = chatOwnerTag(USER_A);
    expect(chatOwnerTag(USER_A)).toBe(tagA);
    expect(chatOwnerTag(USER_B)).not.toBe(tagA);
    expect(tagA).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(tagA).not.toContain(USER_A.slice(0, 8));
    expect(tagA).not.toBe("guest");
  });

  it("changes with the secret, so the browser cannot make one", () => {
    const tagA = chatOwnerTag(USER_A);
    settings.env.RATE_LIMIT_HMAC_SECRET = "another-made-up-secret-of-32-chars!!";
    expect(chatOwnerTag(USER_A)).not.toBe(tagA);
  });

  it("without the secret gives a tag that matches nothing, and logs it", () => {
    delete settings.env.RATE_LIMIT_HMAC_SECRET;
    const first = chatOwnerTag(USER_A);
    expect(first).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(chatOwnerTag(USER_A)).not.toBe(first);
    expect(log.error).toHaveBeenCalled();
  });
});
