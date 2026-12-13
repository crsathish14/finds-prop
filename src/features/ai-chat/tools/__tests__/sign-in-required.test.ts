import { beforeEach, describe, expect, it, vi } from "vitest";
import { TOOL_CONTEXT } from "./fixtures";

// UT-ai-tool-sign-in (ADR-171): a guest (a customer who is not signed in, inside the free messages) may search homes and,
// since 29 Nov 2026 (owner: guests see projects in the chat), projects, through the server-only reads. A project's own
// details, the comparison, the localities and a builder's projects still refuse a guest with `sign_in_required` and make
// no read at all; a signed-in customer gets everything.

const reads = {
  getSearchResults: vi.fn(),
  getProjects: vi.fn(),
  getProjectsForGuest: vi.fn(),
  getLocalityCounts: vi.fn(),
  getBuilderDirectory: vi.fn(),
  getBuilderProfile: vi.fn(),
};

vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@/features/search", async () => ({
  ...(await vi.importActual<Record<string, unknown>>("@/features/search/params")),
  ...(await vi.importActual<Record<string, unknown>>("@/features/search/nearby")),
  ...(await vi.importActual<Record<string, unknown>>("@/features/search/schemas")),
  getSearchResults: reads.getSearchResults,
}));
vi.mock("@/features/projects", async () => {
  const schemas = await vi.importActual<Record<string, unknown>>("@/features/projects/schemas");
  const view = await vi.importActual<Record<string, unknown>>("@/features/projects/view");
  const address = await vi.importActual<Record<string, unknown>>("@/features/projects/address");
  return {
    ...schemas,
    ...view,
    ...address,
    getProjects: reads.getProjects,
    getProjectsForGuest: reads.getProjectsForGuest,
    getProject: vi.fn(),
    PROJECT_LIST_LIMIT: 120,
  };
});
vi.mock("../../queries", () => ({
  getLocalityCounts: reads.getLocalityCounts,
  getBuilderDirectory: reads.getBuilderDirectory,
  getBuilderProfile: reads.getBuilderProfile,
}));

const { runTool } = await import("../run");
const { searchPropertiesTool, createSearchPropertiesTool } = await import("../search-properties");
const { getProjectTool } = await import("../get-project");
const { searchProjectsTool } = await import("../search-projects");
const { listLocalitiesTool } = await import("../list-localities");
const { getBuilderTool } = await import("../get-builder");
const { compareProjectsTool } = await import("../compare-projects");
const { TOOL_ERROR_HINTS } = await import("../types");

const SIGNED_OUT = { ...TOOL_CONTEXT, signedIn: false };

const NO_FILTERS = {
  listingType: null,
  propertyTypes: null,
  bhk: null,
  minPrice: null,
  maxPrice: null,
  city: null,
  locality: null,
  keyword: null,
  label: null,
  preferLocalities: null,
  preferAmenities: null,
  preferFurnishing: null,
  sort: null,
  page: null,
};

const PROJECT_FILTERS = {
  city: null,
  locality: null,
  status: null,
  propertyTypes: null,
  bhk: null,
  maxPrice: null,
  prime: null,
  preferLocalities: null,
  preferAmenities: null,
  page: null,
};

const CASES = [
  ["get_project", getProjectTool, { slug: "kadal-vista" }],
  ["list_localities", listLocalitiesTool, { search: null }],
  ["get_builder", getBuilderTool, { builderId: null, name: "Casagrand" }],
  ["compare_projects", compareProjectsTool, { slugs: ["kadal-vista", "vana-heights"] }],
] as const;

const GUEST_HOMES = {
  status: "ok",
  homes: [],
  total: 0,
  readAt: "2026-11-13T10:12:00.000Z",
};

const NO_PROJECTS = { status: "ok", projects: [], readAt: "2026-11-13T10:12:00.000Z" };

beforeEach(() => {
  vi.clearAllMocks();
  reads.getProjects.mockResolvedValue(NO_PROJECTS);
  reads.getProjectsForGuest.mockResolvedValue(NO_PROJECTS);
});

describe("UT-ai-tool-sign-in: a guest's project tools (owner, 29 Nov 2026)", () => {
  it("lets a guest search projects, through the server-only read and never the customer's own", async () => {
    const outcome = await runTool(
      [searchProjectsTool],
      { name: "search_projects", input: PROJECT_FILTERS },
      SIGNED_OUT,
    );
    expect(outcome.status).toBe("ok");
    expect(reads.getProjectsForGuest).toHaveBeenCalledTimes(1);
    expect(reads.getProjects).not.toHaveBeenCalled();
  });

  it("reads a signed-in customer's projects as themself", async () => {
    await runTool(
      [searchProjectsTool],
      { name: "search_projects", input: PROJECT_FILTERS },
      TOOL_CONTEXT,
    );
    expect(reads.getProjects).toHaveBeenCalledTimes(1);
    expect(reads.getProjectsForGuest).not.toHaveBeenCalled();
  });

  it("lists a guest's matching projects with the homes, through the server-only read", async () => {
    reads.getSearchResults.mockResolvedValue(GUEST_HOMES);
    await runTool(
      [searchPropertiesTool],
      { name: "search_properties", input: NO_FILTERS },
      SIGNED_OUT,
    );
    expect(reads.getProjectsForGuest).toHaveBeenCalledTimes(1);
    expect(reads.getProjects).not.toHaveBeenCalled();
  });
});

describe("UT-ai-tool-sign-in: the tools that still refuse a guest", () => {
  it.each(CASES)("%s answers sign_in_required and reads nothing", async (name, tool, input) => {
    const outcome = await runTool([tool], { name, input }, SIGNED_OUT);
    expect(outcome.status).toBe("error");
    expect(outcome.status === "error" && outcome.code).toBe("sign_in_required");
    for (const read of Object.values(reads)) expect(read).not.toHaveBeenCalled();
  });

  it("tells the model to use the sign-in button and to list nothing from memory", async () => {
    const outcome = await runTool(
      [listLocalitiesTool],
      { name: "list_localities", input: { search: null } },
      SIGNED_OUT,
    );
    expect(outcome.content).toContain("[[link:sign_in]]");
    expect(TOOL_ERROR_HINTS.sign_in_required).toMatch(/Do not name, list or guess/);
    expect(outcome.content).not.toMatch(/database|permission|42501/i);
  });

  it("runs the read for a signed-in customer", async () => {
    reads.getLocalityCounts.mockResolvedValue({
      localities: [],
      complete: true,
      readAt: "2026-11-13T10:12:00.000Z",
    });
    const outcome = await runTool(
      [listLocalitiesTool],
      { name: "list_localities", input: { search: null } },
      TOOL_CONTEXT,
    );
    expect(outcome.status).toBe("ok");
    expect(reads.getLocalityCounts).toHaveBeenCalledTimes(1);
  });
});

describe("UT-ai-tool-guest-homes: a guest searches homes through the narrow read", () => {
  it("asks for the guest read when the customer is not signed in, and answers", async () => {
    reads.getSearchResults.mockResolvedValue(GUEST_HOMES);
    const outcome = await runTool(
      [searchPropertiesTool],
      { name: "search_properties", input: NO_FILTERS },
      SIGNED_OUT,
    );
    expect(outcome.status).toBe("ok");
    expect(reads.getSearchResults).toHaveBeenCalledTimes(1);
    expect(reads.getSearchResults.mock.calls[0]?.[1]).toEqual({ guest: true });
  });

  it("asks for the customer's own read when signed in", async () => {
    reads.getSearchResults.mockResolvedValue(GUEST_HOMES);
    await runTool(
      [searchPropertiesTool],
      { name: "search_properties", input: NO_FILTERS },
      TOOL_CONTEXT,
    );
    expect(reads.getSearchResults.mock.calls[0]?.[1]).toEqual({ guest: false });
  });

  it("lets a guest search by the filters without a place, and refuses a place (it looks at project localities)", async () => {
    const lookup = vi.fn();
    const tool = createSearchPropertiesTool(lookup);
    reads.getSearchResults.mockResolvedValue(GUEST_HOMES);
    const withoutPlace = await runTool(
      [tool],
      { name: "search_properties", input: { ...NO_FILTERS, place: null, radiusKm: null } },
      SIGNED_OUT,
    );
    expect(withoutPlace.status).toBe("ok");
    const withPlace = await runTool(
      [tool],
      { name: "search_properties", input: { ...NO_FILTERS, place: "Velachery", radiusKm: null } },
      SIGNED_OUT,
    );
    expect(withPlace.status === "error" && withPlace.code).toBe("sign_in_required");
    expect(lookup).not.toHaveBeenCalled();
  });

  it("tells the model what a guest may still do", () => {
    expect(TOOL_ERROR_HINTS.sign_in_required).toMatch(
      /Homes can still be searched without signing in/,
    );
  });
});
