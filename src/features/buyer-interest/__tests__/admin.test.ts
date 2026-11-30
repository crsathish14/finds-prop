import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));
const { closeInterest, shareInterest, shareRefusal } = await import("../admin");

// UT-buyer-interest-admin (ADR-226): Send to builder and Dismiss as the admin's page sees them.

const INPUT = {
  userId: "00000000-0000-4000-8000-0000000000c1",
  kind: "project" as const,
  key: "kadal-vista",
};

describe("UT-buyer-interest-admin", () => {
  it("names the rule a refused share broke, and nothing else", () => {
    expect(shareRefusal("interest.week_limit")).toBe("week_limit");
    expect(shareRefusal("interest.no_consent")).toBe("no_consent");
    expect(shareRefusal("interest.not_admin")).toBeNull();
    expect(shareRefusal("interest.shared")).toBeNull();
    expect(shareRefusal("something else")).toBeNull();
    expect(shareRefusal(undefined)).toBeNull();
  });

  it("answers shared, or the reason the database gave", async () => {
    const ok = { share: vi.fn(async () => ({ error: null })), close: vi.fn() };
    await expect(shareInterest(ok, { ...INPUT, note: "Wants a 3 BHK" })).resolves.toEqual({
      outcome: "shared",
    });
    expect(ok.share).toHaveBeenCalledWith({ ...INPUT, note: "Wants a 3 BHK" });
    const refused = {
      share: vi.fn(async () => ({ error: { message: "interest.enquired_directly" } })),
      close: vi.fn(),
    };
    await expect(shareInterest(refused, INPUT)).resolves.toEqual({ outcome: "enquired_directly" });
  });

  it("throws any other failure, such as a caller who is not the admin", async () => {
    const denied = {
      share: vi.fn(async () => ({ error: { message: "interest.not_admin" } })),
      close: vi.fn(),
    };
    await expect(shareInterest(denied, INPUT)).rejects.toMatchObject({
      message: "interest.not_admin",
    });
  });

  it("moves a row to Closed and back", async () => {
    const store = { share: vi.fn(), close: vi.fn(async () => ({ error: null })) };
    await expect(closeInterest(store, { ...INPUT, closed: true })).resolves.toEqual({
      closed: true,
    });
    await expect(closeInterest(store, { ...INPUT, closed: false })).resolves.toEqual({
      closed: false,
    });
    const gone = {
      share: vi.fn(),
      close: vi.fn(async () => ({ error: { message: "interest.not_found" } })),
    };
    await expect(closeInterest(gone, { ...INPUT, closed: true })).resolves.toEqual({
      outcome: "not_found",
    });
  });
});
