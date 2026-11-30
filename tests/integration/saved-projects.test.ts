import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient } from "./support/clients";
import {
  createBuilderRecord,
  grantRole,
  removeTestUser,
  signInTestCustomer,
  type TestUser,
} from "./support/users";

const session: { current: TestUser | null } = { current: null };
vi.mock("@/server/supabase/server", () => ({
  // The real one reads the browser's cookies; here the signed-in test client plays the visitor.
  createServerSupabase: async () => session.current?.client,
}));

const { saveProject, unsaveProject } = await import("@/features/saved/service");
const { savedProjectStore } = await import("@/features/saved/store");

const RUN = randomUUID().slice(0, 8);
const LIVE = `it-saved-live-${RUN}`;
const PENDING = `it-saved-pending-${RUN}`;

/**
 * ADR-227: a project is saved like a home, only when the public can see it. The visitor here is also the builder of
 * both projects, so they can read their own pending project's id: the store still answers "not found" for it, because
 * it asks the database whether the project is live (the rule the insert checks too).
 */
describe("IT-saved-projects: saving a project against a real database (ADR-227)", () => {
  let visitor: TestUser;
  let liveId: string;
  let pendingId: string;

  async function addProject(slug: string, live: boolean, builderId: string): Promise<string> {
    const { data, error } = await adminClient()
      .from("projects")
      .insert({
        slug,
        name: `IT saved project ${RUN}`,
        builder_id: builderId,
        locality: "Integration Test Locality",
        moderation: live ? "approved" : "pending",
        published: live,
        ...(live ? { moderated_at: new Date().toISOString() } : {}),
      })
      .select("id")
      .single();
    if (error) throw new Error(`Could not create the test project (${error.code})`);
    return data.id;
  }

  const savedRows = async (projectId: string): Promise<number> => {
    const { count, error } = await adminClient()
      .from("saved_projects")
      .select("id", { count: "exact", head: true })
      .eq("project_id", projectId);
    if (error) throw new Error("Could not count the saved rows");
    return count ?? 0;
  };

  beforeAll(async () => {
    visitor = await signInTestCustomer();
    session.current = visitor;
    await grantRole(visitor.userId, "builder");
    const builderId = await createBuilderRecord(visitor.userId, { active: true });
    liveId = await addProject(LIVE, true, builderId);
    pendingId = await addProject(PENDING, false, builderId);
  });

  afterAll(async () => {
    const admin = adminClient();
    await admin.from("saved_projects").delete().in("project_id", [liveId, pendingId]);
    await admin.from("projects").delete().in("id", [liveId, pendingId]);
    await removeTestUser();
  });

  it("saves a live project, and saving it again leaves one row", async () => {
    await expect(saveProject(await savedProjectStore(), LIVE)).resolves.toEqual({ saved: true });
    await expect(saveProject(await savedProjectStore(), LIVE)).resolves.toEqual({ saved: true });
    expect(await savedRows(liveId)).toBe(1);
  });

  it("says not found for a project that is not live, even to its own builder, and for one that does not exist", async () => {
    await expect(saveProject(await savedProjectStore(), PENDING)).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    await expect(
      saveProject(await savedProjectStore(), `it-saved-none-${RUN}`),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(await savedRows(pendingId)).toBe(0);
  });

  it("removes the visitor's saved row on an unsave, and a second unsave changes nothing", async () => {
    await expect(unsaveProject(await savedProjectStore(), LIVE)).resolves.toEqual({
      saved: false,
    });
    await expect(unsaveProject(await savedProjectStore(), LIVE)).resolves.toEqual({
      saved: false,
    });
    expect(await savedRows(liveId)).toBe(0);
  });
});
