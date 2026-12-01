import { beforeEach, describe, expect, it, vi } from "vitest";

// UT-ai-guest-homes (ADR-171): the one service-role read a guest's assistant search makes. It calls only the server-only
// function, with the service-role client, and never asks for more than ten homes.
const rpc = vi.fn();
const calls: { method: string; args: unknown[] }[] = [];
/** A stand-in query that records every call and answers with no rows. */
const query: Record<string, unknown> = {};
for (const method of ["from", "select", "in", "eq"]) {
  query[method] = (...args: unknown[]) => {
    calls.push({ method, args });
    return query;
  };
}
query["then"] = (resolve: (value: unknown) => void) => resolve({ data: [], error: null });
vi.mock("server-only", () => ({}));
vi.mock("../../supabase/admin.server", () => ({
  createAdminSupabase: () => ({ rpc, from: query["from"] }),
}));

const { guestSearchHomes, guestProjectList, guestProjectExtras, GUEST_HOMES_MAX } =
  await import("../guest-home-search");

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  rpc.mockResolvedValue({ data: [], error: null });
});

describe("UT-ai-guest-homes: the guest's narrow read", () => {
  it("calls guest_search_properties and nothing else", async () => {
    await guestSearchHomes({ p_sort: "newest", p_locality: "Adyar", p_limit: 5 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("guest_search_properties", {
      p_sort: "newest",
      p_locality: "Adyar",
      p_limit: 5,
    });
  });

  it("never asks for more than ten homes, and asks for ten when no limit is given", async () => {
    await guestSearchHomes({ p_limit: 120 });
    await guestSearchHomes({});
    await guestSearchHomes({ p_limit: 0 });
    expect(rpc.mock.calls.map((call) => (call[1] as { p_limit: number }).p_limit)).toEqual([
      GUEST_HOMES_MAX,
      GUEST_HOMES_MAX,
      1,
    ]);
    expect(GUEST_HOMES_MAX).toBe(10);
  });
});

describe("UT-ai-guest-projects: a guest's project reads in the chat (owner, 29 Nov 2026)", () => {
  it("runs the same live list a signed-in visitor gets, with the limit and the city given", async () => {
    await guestProjectList(120, null);
    await guestProjectList(120, "chennai");
    expect(rpc.mock.calls).toEqual([
      ["live_project_list", { p_limit: 120 }],
      ["live_project_list", { p_limit: 120, p_city: "chennai" }],
    ]);
  });

  it("reads the ranking columns of approved, published projects only, by slug", async () => {
    await guestProjectExtras(["kadal-vista"]);
    expect(calls.map((call) => call.method)).toEqual(["from", "select", "in", "eq", "eq"]);
    expect(calls[0]?.args).toEqual(["projects"]);
    expect(String(calls[1]?.args[0])).not.toMatch(/phone|email|owner|moderation_note|\*/u);
    expect(calls.slice(2).map((call) => call.args)).toEqual([
      ["slug", ["kadal-vista"]],
      ["moderation", "approved"],
      ["published", true],
    ]);
  });
});
