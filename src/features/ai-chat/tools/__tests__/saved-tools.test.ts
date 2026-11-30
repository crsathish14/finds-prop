import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActionError } from "@/server/actions/normalise-error";
import type { ToolContext } from "../types";
import { projectData, propertyData, READ_AT, TOOL_CONTEXT } from "./fixtures";

// UT-ai-saved-tools (ADR-228): `get_saved` reads the signed-in customer's own saved list and `save_listing` saves or
// removes a home or project the chat showed. The reads, the session and the saving rules are stand-ins.

const getProperty = vi.fn();
const getProject = vi.fn();
const getSessionView = vi.fn();
const savedRefs = vi.fn();
const saveHome = vi.fn();
const unsaveHome = vi.fn();
const saveProject = vi.fn();
const unsaveProject = vi.fn();

vi.mock("@/server/logger", () => ({ logger: { error: vi.fn(), warn: vi.fn() } }));
vi.mock("@/server/auth/get-session-view", () => ({ getSessionView }));
vi.mock("@/features/property", async () => {
  const { amenityList, perSqftRupees } = await import("@/features/property/view");
  return { getProperty, amenityList, perSqftRupees };
});
vi.mock("@/features/projects", async () => {
  const { bhkSizes, priceOf } = await import("@/features/projects/view");
  const { isProjectSlug } = await import("@/features/projects/address");
  const { OFFER_TYPES, PRICE_TYPES } = await import("@/features/projects/schemas");
  return { getProject, bhkSizes, priceOf, isProjectSlug, OFFER_TYPES, PRICE_TYPES };
});
vi.mock("@/features/saved", () => ({
  savedRefs,
  saveHome,
  unsaveHome,
  saveProject,
  unsaveProject,
  savedStore: async () => ({ store: "homes" }),
  savedProjectStore: async () => ({ store: "projects" }),
}));
vi.mock("../../ranking/reads.server", async () => {
  const { PROJECT_PRIME_DEFAULTS } = await import("@/lib/project-prime");
  return { getPrimeRules: async () => PROJECT_PRIME_DEFAULTS };
});

const { runTool } = await import("../run");
const { getSavedTool, GET_SAVED_MAX } = await import("../get-saved");
const { saveListingTool } = await import("../save-listing");

const CUSTOMER = {
  userId: "11111111-1111-4111-8111-111111111111",
  roles: ["customer"],
  phoneVerified: true,
  builderId: null,
};

const ref = (kind: "home" | "project", key: string) => ({ kind, key, savedAt: READ_AT });

beforeEach(() => {
  vi.clearAllMocks();
  getSessionView.mockResolvedValue(CUSTOMER);
  getProperty.mockImplementation(async (shortId: string) =>
    shortId === "gonegone"
      ? { status: "missing" }
      : { status: "found", readAt: READ_AT, property: propertyData({ shortId, slug: "a-home" }) },
  );
  getProject.mockImplementation(async (slug: string) =>
    slug === "gone-project"
      ? { status: "missing", readAt: READ_AT }
      : { status: "found", readAt: READ_AT, project: projectData({ slug }) },
  );
  saveHome.mockResolvedValue({ saved: true });
  saveProject.mockResolvedValue({ saved: true });
  unsaveHome.mockResolvedValue({ saved: false });
  unsaveProject.mockResolvedValue({ saved: false });
});

describe("get_saved: the customer's own saved list (ADR-228)", () => {
  const read = (input: unknown, context = TOOL_CONTEXT) =>
    runTool([getSavedTool], { name: "get_saved", input }, context);

  it("is for signed-in customers only, and reads nothing otherwise", async () => {
    const outcome = await read({ kind: null }, { ...TOOL_CONTEXT, signedIn: false });
    expect(outcome).toMatchObject({ status: "error", code: "sign_in_required" });
    expect(savedRefs).not.toHaveBeenCalled();
  });

  it("lists homes and projects newest saved first, leaves out one no longer listed, and draws their cards", async () => {
    savedRefs.mockResolvedValue([
      ref("project", "kadal-vista"),
      ref("home", "k3x9a2bd"),
      ref("home", "gonegone"),
      ref("project", "gone-project"),
    ]);
    const outcome = await read({ kind: null });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(outcome.output).toMatchObject({
      total: 2,
      items: [
        { kind: "project", slug: "kadal-vista" },
        { kind: "home", homeId: "k3x9a2bd" },
      ],
    });
    expect(outcome.references).toEqual([
      { kind: "project", slug: "kadal-vista" },
      { kind: "home", homeId: "k3x9a2bd", slug: "a-home" },
    ]);
  });

  it("keeps only the kind asked for", async () => {
    savedRefs.mockResolvedValue([ref("project", "kadal-vista"), ref("home", "k3x9a2bd")]);
    const outcome = await read({ kind: "homes" });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(outcome.output).toMatchObject({ total: 1, items: [{ kind: "home" }] });
  });

  it("holds at most ten, and says how many there are", async () => {
    savedRefs.mockResolvedValue(
      Array.from("abcdefghjkmnpq", (letter) => ref("home", letter.repeat(8))),
    );
    const outcome = await read({ kind: "all" });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    const output = outcome.output as { total: number; items: unknown[] };
    expect(output.total).toBe(14);
    expect(output.items).toHaveLength(GET_SAVED_MAX);
    expect(outcome.references).toHaveLength(GET_SAVED_MAX);
  });
});

describe("save_listing: saving or removing in words, without a confirm card (ADR-228)", () => {
  const shownKeys = new Set(["home:k3x9a2bd", "project:kadal-vista", "project:gone-project"]);
  const context = { ...TOOL_CONTEXT, shown: (key: string) => shownKeys.has(key) };
  const call = (input: unknown, using: ToolContext = context) =>
    runTool([saveListingTool], { name: "save_listing", input }, using);

  it("saves a home the chat showed, for the session's account, and draws its card", async () => {
    const outcome = await call({ action: "save", homeId: "k3x9a2bd", slug: null });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(saveHome).toHaveBeenCalledWith({ store: "homes" }, "k3x9a2bd");
    expect(outcome.output).toMatchObject({
      status: "saved",
      kind: "home",
      homeId: "k3x9a2bd",
      slug: null,
    });
    expect(outcome.references).toEqual([{ kind: "home", homeId: "k3x9a2bd", slug: "a-home" }]);
  });

  it("removes a project, and draws no card for it", async () => {
    const outcome = await call({ action: "remove", homeId: null, slug: " Kadal-Vista " });
    if (outcome.status !== "ok") throw new Error(outcome.content);
    expect(unsaveProject).toHaveBeenCalledWith({ store: "projects" }, "kadal-vista");
    expect(outcome.output).toMatchObject({ status: "removed", kind: "project", slug: null });
    expect(outcome.references).toEqual([]);
  });

  it("refuses one the chat has not shown, and changes nothing", async () => {
    const outcome = await call({ action: "save", homeId: null, slug: "vana-heights" });
    expect(outcome).toMatchObject({ status: "error", code: "not_shown" });
    expect(saveProject).not.toHaveBeenCalled();
    const none = await call(
      { action: "save", homeId: "k3x9a2bd", slug: null },
      { ...TOOL_CONTEXT },
    );
    expect(none).toMatchObject({ status: "error", code: "not_shown" });
  });

  it("asks for exactly one id in the right form", async () => {
    for (const input of [
      { action: "save", homeId: "k3x9a2bd", slug: "kadal-vista" },
      { action: "save", homeId: null, slug: null },
      { action: "save", homeId: "not an id", slug: null },
    ]) {
      expect(await call(input)).toMatchObject({ status: "error", code: "invalid_input" });
    }
  });

  it("is for a signed-in customer with a verified phone only", async () => {
    expect(
      await call(
        { action: "save", homeId: "k3x9a2bd", slug: null },
        { ...context, signedIn: false },
      ),
    ).toMatchObject({ status: "error", code: "sign_in_required" });
    getSessionView.mockResolvedValue({ ...CUSTOMER, phoneVerified: false });
    expect(await call({ action: "save", homeId: "k3x9a2bd", slug: null })).toMatchObject({
      status: "error",
      code: "sign_in_required",
    });
    expect(saveHome).not.toHaveBeenCalled();
  });

  it("says not available for one that is not listed now", async () => {
    expect(await call({ action: "save", homeId: null, slug: "gone-project" })).toMatchObject({
      status: "error",
      code: "not_available",
    });
    saveHome.mockRejectedValue(new ActionError("NOT_FOUND", "No visible home has this id"));
    expect(await call({ action: "save", homeId: "k3x9a2bd", slug: null })).toMatchObject({
      status: "error",
      code: "not_available",
    });
  });
});
