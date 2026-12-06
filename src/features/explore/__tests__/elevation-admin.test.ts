import { describe, expect, it, vi } from "vitest";
import { createDefineAction, type ActionDeps } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import type { SessionView } from "@/server/auth/session";
import { createLogger } from "@/server/logger";
import type * as LoggerModule from "@/server/logger";
import {
  removeProjectElevationConfig,
  saveProjectElevationConfig,
  undoProjectElevationConfig,
} from "../action-config";
import {
  ElevationRefused,
  mapElevationError,
  removeElevation,
  saveElevation,
  undoElevation,
  type ElevationOutcome,
  type ProjectElevationState,
  type ProjectElevationStore,
} from "../elevation/admin";
import { SAMPLE_ELEVATION } from "../elevation/sample";

vi.mock("server-only", () => ({}));
vi.mock("@/server/logger", async (original) => ({
  ...(await original<typeof LoggerModule>()),
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("@/server/supabase/server", () => ({ createServerSupabase: vi.fn() }));
vi.mock("next/navigation", () => ({ unstable_rethrow: vi.fn() }));

const PROJECT = "00000000-0000-4000-a000-000000000001";
const SAMPLE_TEXT = JSON.stringify(SAMPLE_ELEVATION, null, 2);
const OTHER = { version: 1, outline: { shape: "rectangle", width: 20, depth: 12 } };

const apartment: ProjectElevationState = {
  projectId: PROJECT,
  slug: "sea-breeze",
  name: "Sea Breeze",
  propertyType: "apartment",
  towerCount: 1,
  floorCount: 3,
  elevation: null,
  previous: null,
};

/** A stand-in store over one project; records what was written. */
function storeOf(start: ProjectElevationState, refuse?: ElevationRefused | ActionError) {
  let state = start;
  const writes: string[] = [];
  const store: ProjectElevationStore = {
    read: () => Promise.resolve(state),
    save: (_projectId, description) => {
      writes.push(description === null ? "remove" : "save");
      if (refuse) return Promise.reject(refuse);
      if (description !== state.elevation)
        state = { ...state, elevation: description, previous: state.elevation };
      return Promise.resolve(state);
    },
    undo: () => {
      writes.push("undo");
      if (refuse) return Promise.reject(refuse);
      state = { ...state, elevation: state.previous, previous: state.elevation };
      return Promise.resolve(state);
    },
  };
  return { store, writes };
}

function doneState(outcome: ElevationOutcome): ProjectElevationState {
  if (outcome.outcome !== "done") throw new Error(`expected done, got ${outcome.outcome}`);
  return outcome.state;
}

describe("UT-elevation-admin: the admin's save, undo and remove of a building description (ADR-237 part 2)", () => {
  it("saves a description that passes the rules with the project's G + N, storing the pasted JSON", async () => {
    const { store, writes } = storeOf(apartment);
    const state = doneState(
      await saveElevation(store, { projectId: PROJECT, description: SAMPLE_TEXT }),
    );
    expect(writes).toEqual(["save"]);
    expect(state.elevation).toEqual(SAMPLE_ELEVATION);
    expect(state.previous).toBeNull();
  });

  it("answers the rules' own problems and writes nothing", async () => {
    const { store, writes } = storeOf(apartment);
    const result = await saveElevation(store, {
      projectId: PROJECT,
      description: '{"version": 1, "outline": {"shape": "oval", "width": 10, "depth": 10}}',
    });
    expect(result.outcome).toBe("problems");
    expect(result.outcome === "problems" && result.problems.length).toBeGreaterThan(0);
    expect(writes).toEqual([]);
  });

  it("checks floor rows against the project's G + N", async () => {
    const { store, writes } = storeOf({ ...apartment, floorCount: 1 });
    const result = await saveElevation(store, { projectId: PROJECT, description: SAMPLE_TEXT });
    expect(result.outcome).toBe("problems");
    expect(writes).toEqual([]);
  });

  it("answers text that is not JSON with a problem, not an error", async () => {
    const { store } = storeOf(apartment);
    const result = await saveElevation(store, { projectId: PROJECT, description: "{ not json" });
    expect(result.outcome).toBe("problems");
  });

  it("refuses a villa (D1) and a project without G + N (D2) before checking the text", async () => {
    const villa = storeOf({ ...apartment, propertyType: "villa", floorCount: null });
    expect(await saveElevation(villa.store, { projectId: PROJECT, description: "{" })).toEqual({
      outcome: "refused",
      reason: "wrong_kind",
    });
    const noFloors = storeOf({ ...apartment, floorCount: null });
    expect(
      await saveElevation(noFloors.store, { projectId: PROJECT, description: SAMPLE_TEXT }),
    ).toEqual({
      outcome: "refused",
      reason: "no_floors",
    });
    expect([...villa.writes, ...noFloors.writes]).toEqual([]);
  });

  it("lets an office have one", async () => {
    const { store } = storeOf({ ...apartment, propertyType: "office" });
    expect(
      (await saveElevation(store, { projectId: PROJECT, description: SAMPLE_TEXT })).outcome,
    ).toBe("done");
  });

  it("turns the database's refusal (the project changed meanwhile) into the same outcome", async () => {
    const { store } = storeOf(apartment, new ElevationRefused("no_floors"));
    expect(await saveElevation(store, { projectId: PROJECT, description: SAMPLE_TEXT })).toEqual({
      outcome: "refused",
      reason: "no_floors",
    });
  });

  it("lets an unexpected failure through as an error", async () => {
    const { store } = storeOf(apartment, new ActionError("NOT_FOUND", "gone"));
    await expect(
      saveElevation(store, { projectId: PROJECT, description: SAMPLE_TEXT }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("undoes: the previous comes back and the current becomes the previous", async () => {
    const { store, writes } = storeOf({
      ...apartment,
      elevation: OTHER,
      previous: SAMPLE_ELEVATION,
    });
    const state = doneState(await undoElevation(store, { projectId: PROJECT }));
    expect(writes).toEqual(["undo"]);
    expect(state.elevation).toEqual(SAMPLE_ELEVATION);
    expect(state.previous).toEqual(OTHER);
  });

  it("refuses an undo with nothing to bring back", async () => {
    const { store, writes } = storeOf({ ...apartment, elevation: OTHER });
    expect(await undoElevation(store, { projectId: PROJECT })).toEqual({
      outcome: "refused",
      reason: "nothing_to_undo",
    });
    expect(writes).toEqual([]);
  });

  it("checks the previous one again with today's G + N before bringing it back", async () => {
    const { store, writes } = storeOf({
      ...apartment,
      floorCount: 1,
      elevation: OTHER,
      previous: SAMPLE_ELEVATION,
    });
    expect((await undoElevation(store, { projectId: PROJECT })).outcome).toBe("problems");
    expect(writes).toEqual([]);
  });

  it("removes, keeping the removed one for undo", async () => {
    const { store, writes } = storeOf({ ...apartment, elevation: SAMPLE_ELEVATION });
    const state = doneState(await removeElevation(store, { projectId: PROJECT }));
    expect(writes).toEqual(["remove"]);
    expect(state.elevation).toBeNull();
    expect(state.previous).toEqual(SAMPLE_ELEVATION);
  });

  it.each([
    [{ message: "project.elevation_kind", code: "55000" }, "wrong_kind"],
    [{ message: "project.elevation_floors", code: "55000" }, "no_floors"],
    [{ message: "project.elevation_no_previous", code: "55000" }, "nothing_to_undo"],
  ])("maps the database's %o to the refusal %s", (failure, reason) => {
    const mapped = mapElevationError(failure);
    expect(mapped).toBeInstanceOf(ElevationRefused);
    expect(mapped instanceof ElevationRefused && mapped.reason).toBe(reason);
  });

  it.each([
    [{ message: "project.not_found", code: "P0002" }, "NOT_FOUND"],
    [{ message: "project.not_allowed", code: "42501" }, "FORBIDDEN"],
    [{ code: "42501" }, "FORBIDDEN"],
    [{ message: "project.elevation_invalid", code: "22023" }, "VALIDATION"],
    [{ code: "23514" }, "VALIDATION"],
    [{ code: "08006" }, "INTERNAL"],
  ])("maps the database's %o to the action error %s", (failure, code) => {
    const mapped = mapElevationError(failure);
    expect(mapped).toBeInstanceOf(ActionError);
    expect(mapped instanceof ActionError && mapped.code).toBe(code);
  });
});

const admin: SessionView = {
  userId: "00000000-0000-4000-8000-0000000000ad",
  roles: ["customer", "super_admin"],
  phoneVerified: false,
  builderId: null,
};
const customer: SessionView = { ...admin, roles: ["customer"], phoneVerified: true };
const builder: SessionView = {
  ...admin,
  roles: ["customer", "builder"],
  builderId: "00000000-0000-4000-8000-0000000000b1",
};

function harness(outcome: ElevationOutcome, session: SessionView | null = admin, limited = false) {
  const calls: string[] = [];
  const deps: ActionDeps = {
    newRequestId: () => "req-1",
    getSession: () => Promise.resolve(session),
    rateLimit: ({ scope }) => {
      calls.push(`rateLimit:${scope}`);
      return limited
        ? Promise.reject(new ActionError("RATE_LIMITED", "too many", { retryAfter: 600 }))
        : Promise.resolve();
    },
    beginIdempotent: () => {
      calls.push("begin");
      return Promise.resolve({ replay: false as const });
    },
    completeIdempotent: () => Promise.resolve(),
    releaseIdempotent: () => Promise.resolve(),
    invalidate: (tags) => {
      calls.push(`invalidate:${tags.join("|")}`);
    },
    audit: () => {
      calls.push("audit");
      return Promise.resolve();
    },
    log: createLogger({}, { write: () => undefined }),
  };
  const define = createDefineAction(deps);
  const handler = () => {
    calls.push("handler");
    return Promise.resolve(outcome);
  };
  return {
    calls,
    save: define({ ...saveProjectElevationConfig, handler }),
    undo: define({ ...undoProjectElevationConfig, handler }),
    remove: define({ ...removeProjectElevationConfig, handler }),
  };
}

const done: ElevationOutcome = {
  outcome: "done",
  state: { ...apartment, elevation: SAMPLE_ELEVATION },
};

describe("UT-elevation-actions: who may change a building description, and what it refreshes (ADR-237 part 2)", () => {
  it("lets the super admin save, undo and remove: the admin_edit limit, the handler, the project's tags, no audit entry", async () => {
    const { save, undo, remove, calls } = harness(done);
    expect(await save({ projectId: PROJECT, description: SAMPLE_TEXT })).toEqual({
      ok: true,
      data: done,
    });
    expect((await undo({ projectId: PROJECT })).ok).toBe(true);
    expect((await remove({ projectId: PROJECT })).ok).toBe(true);
    const once = [
      "rateLimit:admin_edit",
      "handler",
      "invalidate:projects|project:sea-breeze|home-projects",
    ];
    expect(calls).toEqual([...once, ...once, ...once]);
  });

  it("answers problems as data, so the box can show the sentences, and refreshes nothing", async () => {
    const problems: ElevationOutcome = {
      outcome: "problems",
      problems: ["Side 1: the bays add up to 16 m."],
    };
    const { save, calls } = harness(problems);
    expect(await save({ projectId: PROJECT, description: "{}" })).toEqual({
      ok: true,
      data: problems,
    });
    expect(calls).toEqual(["rateLimit:admin_edit", "handler", "invalidate:"]);
  });

  it.each([
    ["a builder", builder, "FORBIDDEN"],
    ["a customer", customer, "FORBIDDEN"],
    ["a visitor", null, "UNAUTHENTICATED"],
  ] as const)("refuses %s before anything runs (D4)", async (_who, session, code) => {
    const { save, undo, remove, calls } = harness(done, session);
    expect(await save({ projectId: PROJECT, description: SAMPLE_TEXT })).toMatchObject({
      ok: false,
      code,
    });
    expect(await undo({ projectId: PROJECT })).toMatchObject({ ok: false, code });
    expect(await remove({ projectId: PROJECT })).toMatchObject({ ok: false, code });
    expect(calls).toEqual([]);
  });

  it("stops at the admin_edit limit before the handler runs", async () => {
    const { save, calls } = harness(done, admin, true);
    expect(await save({ projectId: PROJECT, description: SAMPLE_TEXT })).toMatchObject({
      ok: false,
      code: "RATE_LIMITED",
    });
    expect(calls).toEqual(["rateLimit:admin_edit"]);
  });

  it("refuses a bad project id or an empty description as input", async () => {
    const { save, undo } = harness(done);
    expect(await save({ projectId: "nope", description: SAMPLE_TEXT })).toMatchObject({
      ok: false,
      code: "VALIDATION",
    });
    expect(await save({ projectId: PROJECT, description: "" })).toMatchObject({
      ok: false,
      code: "VALIDATION",
    });
    expect(await undo({ projectId: 7 })).toMatchObject({ ok: false, code: "VALIDATION" });
  });
});

describe("UT-elevation-store: the admin's calls to the database (ADR-237 part 2)", () => {
  const row = {
    id: PROJECT,
    slug: "sea-breeze",
    name: "Sea Breeze",
    property_type: "apartment",
    tower_count: 1,
    floor_count: 3,
    elevation: SAMPLE_ELEVATION,
    elevation_previous: null,
  };

  async function storeWith(answer: {
    data: unknown;
    error: { code?: string; message?: string } | null;
  }) {
    const calls: [string, unknown][] = [];
    const client = {
      rpc: (name: string, args: unknown) => {
        calls.push([name, args]);
        return Promise.resolve(answer);
      },
    };
    const { projectElevationStore } = await import("../elevation/service");
    return { store: projectElevationStore(client as never), calls };
  }

  it("reads, saves, removes and undoes through the three functions, as the admin", async () => {
    const { store, calls } = await storeWith({ data: row, error: null });
    const expected: ProjectElevationState = { ...apartment, elevation: SAMPLE_ELEVATION };
    expect(await store.read(PROJECT)).toEqual(expected);
    expect(await store.save(PROJECT, SAMPLE_ELEVATION)).toEqual(expected);
    await store.save(PROJECT, null);
    await store.undo(PROJECT);
    expect(calls).toEqual([
      ["admin_project_elevation", { p_project: PROJECT }],
      ["admin_set_project_elevation", { p_project: PROJECT, p_description: SAMPLE_ELEVATION }],
      ["admin_set_project_elevation", { p_project: PROJECT, p_description: null }],
      ["admin_undo_project_elevation", { p_project: PROJECT }],
    ]);
  });

  it("throws a refusal the rules explain, and the usual errors for the rest", async () => {
    const refused = await storeWith({
      data: null,
      error: { code: "55000", message: "project.elevation_floors" },
    });
    await expect(refused.store.save(PROJECT, SAMPLE_ELEVATION)).rejects.toBeInstanceOf(
      ElevationRefused,
    );
    const forbidden = await storeWith({
      data: null,
      error: { code: "42501", message: "project.not_allowed" },
    });
    await expect(forbidden.store.read(PROJECT)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const odd = await storeWith({ data: { id: "nope" }, error: null });
    await expect(odd.store.read(PROJECT)).rejects.toMatchObject({ code: "INTERNAL" });
  });

  it("gives the box's read as null when the project is not there", async () => {
    const { createServerSupabase } = await import("@/server/supabase/server");
    vi.mocked(createServerSupabase).mockResolvedValue({
      rpc: () =>
        Promise.resolve({ data: null, error: { code: "P0002", message: "project.not_found" } }),
    } as never);
    const { getProjectElevation } = await import("../elevation/service");
    expect(await getProjectElevation(PROJECT)).toBeNull();
  });
});
