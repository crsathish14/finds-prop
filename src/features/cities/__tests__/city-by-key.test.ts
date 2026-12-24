import { beforeEach, describe, expect, it, vi } from "vitest";

const maybeSingle = vi.fn();
const eq = vi.fn(() => ({ maybeSingle }));
const select = vi.fn(() => ({ eq }));
const from = vi.fn(() => ({ select }));
const error = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheTag: vi.fn(), cacheLife: vi.fn() }));
vi.mock("@/server/supabase/public", () => ({ createPublicSupabase: () => ({ from }) }));
vi.mock("@/server/logger", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  logger: { warn: vi.fn(), error },
}));

const { getCityByKey } = await import("../queries");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getCityByKey (ADR-264): a city key in a link is checked against the cities table", () => {
  it("reads the two public columns of that one key, and gives the city", async () => {
    maybeSingle.mockResolvedValue({ data: { key: "madurai", name: "Madurai" }, error: null });
    expect(await getCityByKey("madurai")).toEqual({ key: "madurai", name: "Madurai" });
    expect(from).toHaveBeenCalledWith("cities");
    expect(select).toHaveBeenCalledWith("key, name");
    expect(eq).toHaveBeenCalledWith("key", "madurai");
  });

  it("gives nothing for a key that is not a city", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await getCityByKey("atlantis")).toBeNull();
  });

  it("gives nothing, and logs only the code, when the read fails", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: { code: "42501" } });
    expect(await getCityByKey("chennai")).toBeNull();
    expect(error).toHaveBeenCalledWith(expect.any(String), { errorCode: "42501" });
  });
});
