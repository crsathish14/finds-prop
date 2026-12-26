import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicJobParams } from "../page-params";
import type { CareersPageData } from "../queries";
import type { JobDetailView } from "../view";

const mocks = vi.hoisted(() => ({ getJob: vi.fn(), warn: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  unstable_rethrow: (error: unknown) => {
    if (error instanceof Error && error.message === "NEXT_REDIRECT") throw error;
  },
}));
vi.mock("@/server/logger", () => ({ logger: { warn: mocks.warn, error: vi.fn(), info: vi.fn() } }));
vi.mock("../queries", () => ({ getJob: mocks.getJob }));

const { getCareersDuties } = await import("../duties");

const NO_PARAMS: PublicJobParams = {
  query: "",
  department: "",
  location: "",
  mode: "",
  type: "",
  page: 1,
};

function pageOf(slugs: string[], total = slugs.length): CareersPageData {
  return {
    list: {
      items: slugs.map((slug) => ({ id: `id-${slug}`, slug }) as never),
      total,
      page: 1,
      pageSize: 12,
      pageCount: 1,
    },
    filters: { departments: [], locations: [], total },
    department: "",
    nothingOpen: total === 0,
  };
}

const jobWith = (responsibilities: string) => ({ responsibilities }) as unknown as JobDetailView;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("getCareersDuties (WEB-BL-022): the first duties of the wide rows", () => {
  it("reads each job through the cached job read and keeps its first three duties", async () => {
    mocks.getJob.mockImplementation(async (slug: string) =>
      slug === "first" ? jobWith("One\n\nTwo\n  Three  \nFour\nFive") : jobWith("Only duty"),
    );
    const duties = await getCareersDuties(pageOf(["first", "second"]), NO_PARAMS);
    expect(duties).toEqual({ first: ["One", "Two", "Three"], second: ["Only duty"] });
    expect(mocks.getJob).toHaveBeenCalledTimes(2);
    expect(mocks.getJob).toHaveBeenCalledWith("first");
  });

  it("gives no duties for a job with an empty box or no job found", async () => {
    mocks.getJob.mockImplementation(async (slug: string) =>
      slug === "first" ? jobWith("   ") : null,
    );
    expect(await getCareersDuties(pageOf(["first", "second"]), NO_PARAMS)).toEqual({
      first: [],
      second: [],
    });
  });

  it("reads nothing when the page is not drawn in wide rows", async () => {
    // Four or more open jobs: the cards.
    expect(await getCareersDuties(pageOf(["first", "second", "c", "d"]), NO_PARAMS)).toEqual({});
    // A filtered list and a later page.
    expect(await getCareersDuties(pageOf(["first"]), { ...NO_PARAMS, mode: "remote" })).toEqual({});
    expect(await getCareersDuties(pageOf(["first"]), { ...NO_PARAMS, page: 2 })).toEqual({});
    // Nothing open.
    expect(await getCareersDuties(pageOf([]), NO_PARAMS)).toEqual({});
    expect(mocks.getJob).not.toHaveBeenCalled();
  });

  it("shows a row without duties, and logs it, when one read fails", async () => {
    mocks.getJob
      .mockRejectedValueOnce(new Error("database down"))
      .mockResolvedValueOnce(jobWith("Works"));
    const duties = await getCareersDuties(pageOf(["first", "second"]), NO_PARAMS);
    expect(duties).toEqual({ first: [], second: ["Works"] });
    expect(mocks.warn).toHaveBeenCalledTimes(1);
  });

  it("never swallows a framework signal such as a redirect", async () => {
    mocks.getJob.mockRejectedValue(new Error("NEXT_REDIRECT"));
    await expect(getCareersDuties(pageOf(["first"]), NO_PARAMS)).rejects.toThrow("NEXT_REDIRECT");
  });
});
