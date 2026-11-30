import { describe, expect, it } from "vitest";
import { saveProject, unsaveProject, type SavedProjectStore } from "../service";

const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const SLUG = "kadal-vista";

/** A store that keeps rows in memory, so the rules can be checked without a database. */
function fakeStore(options: { visible?: boolean; duplicate?: boolean } = {}) {
  const rows = new Set<string>();
  const calls = { find: [] as string[], insert: 0, remove: 0 };
  const store: SavedProjectStore = {
    async findVisibleProject(slug) {
      calls.find.push(slug);
      return options.visible === false ? null : PROJECT_ID;
    },
    async insertSavedProject(projectId) {
      calls.insert += 1;
      if (rows.has(projectId) || options.duplicate) {
        throw Object.assign(new Error("duplicate key"), { code: "23505" });
      }
      rows.add(projectId);
    },
    async deleteSavedProject(projectId) {
      calls.remove += 1;
      rows.delete(projectId);
    },
  };
  return { store, rows, calls };
}

describe("saveProject: saving a project as a home is saved (ADR-227)", () => {
  it("saves a project the visitor can see, found by its slug", async () => {
    const { store, rows, calls } = fakeStore();
    expect(await saveProject(store, SLUG)).toEqual({ saved: true });
    expect(rows.has(PROJECT_ID)).toBe(true);
    expect(calls.find).toEqual([SLUG]);
  });

  it("saving twice is the same as saving once", async () => {
    const { store, rows } = fakeStore();
    await saveProject(store, SLUG);
    expect(await saveProject(store, SLUG)).toEqual({ saved: true });
    expect(rows.size).toBe(1);
  });

  it("treats a row the database already has as saved", async () => {
    const { store } = fakeStore({ duplicate: true });
    await expect(saveProject(store, SLUG)).resolves.toEqual({ saved: true });
  });

  it("says not found for a project that is not live", async () => {
    const { store, rows } = fakeStore({ visible: false });
    await expect(saveProject(store, SLUG)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(rows.size).toBe(0);
  });

  it("passes any other database error on", async () => {
    const boom = Object.assign(new Error("connection reset"), { code: "08006" });
    const store: SavedProjectStore = {
      findVisibleProject: async () => PROJECT_ID,
      insertSavedProject: async () => {
        throw boom;
      },
      deleteSavedProject: async () => undefined,
    };
    await expect(saveProject(store, SLUG)).rejects.toBe(boom);
  });
});

describe("unsaveProject: removing a project from the saved list", () => {
  it("removes a saved project", async () => {
    const { store, rows } = fakeStore();
    await saveProject(store, SLUG);
    expect(await unsaveProject(store, SLUG)).toEqual({ saved: false });
    expect(rows.size).toBe(0);
  });

  it("does nothing for a project that is no longer shown", async () => {
    const { store, calls } = fakeStore({ visible: false });
    expect(await unsaveProject(store, SLUG)).toEqual({ saved: false });
    expect(calls.remove).toBe(0);
  });
});
