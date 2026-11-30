import { describe, expect, it, vi } from "vitest";
import { recordInterestInputSchema } from "../schemas";

vi.mock("server-only", () => ({}));
const { recordSiteInterest } = await import("../service");

// UT-buyer-interest-site (ADR-226): what the website records, and nothing while the setting is off.

describe("UT-buyer-interest-site: the website's points", () => {
  it("accepts a home's page or comparison and a project's page, nothing else", () => {
    expect(
      recordInterestInputSchema.safeParse({ kind: "home", key: "k3m9p2xw", action: "page_view" })
        .success,
    ).toBe(true);
    expect(
      recordInterestInputSchema.safeParse({ kind: "home", key: "k3m9p2xw", action: "compare" })
        .success,
    ).toBe(true);
    expect(
      recordInterestInputSchema.safeParse({
        kind: "project",
        key: "kadal-vista",
        action: "page_view",
      }).success,
    ).toBe(true);
    expect(
      recordInterestInputSchema.safeParse({
        kind: "project",
        key: "kadal-vista",
        action: "compare",
      }).success,
    ).toBe(false);
    expect(
      recordInterestInputSchema.safeParse({ kind: "home", key: "not an id", action: "page_view" })
        .success,
    ).toBe(false);
    expect(
      recordInterestInputSchema.safeParse({ kind: "home", key: "k3m9p2xw", action: "saved" })
        .success,
    ).toBe(false);
  });

  it("records the item for the signed-in customer while the setting is on", async () => {
    const write = vi.fn(async () => undefined);
    await expect(
      recordSiteInterest(
        { enabled: true, write },
        "user-1",
        { kind: "home", key: "k3m9p2xw", action: "page_view" },
        "req-1",
      ),
    ).resolves.toEqual({ recorded: true });
    expect(write).toHaveBeenCalledWith(
      "user-1",
      [{ kind: "home", key: "k3m9p2xw", action: "page_view", source: "site" }],
      "req-1",
    );
  });

  it("records nothing while the setting is off", async () => {
    const write = vi.fn(async () => undefined);
    await expect(
      recordSiteInterest(
        { enabled: false, write },
        "user-1",
        { kind: "project", key: "kadal-vista", action: "page_view" },
        "r",
      ),
    ).resolves.toEqual({ recorded: false });
    expect(write).not.toHaveBeenCalled();
  });
});
