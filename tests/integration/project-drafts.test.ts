import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient } from "./support/clients";
import {
  createBuilderRecord,
  grantRole,
  removeTestAdmin,
  removeTestUser,
  signInTestAdmin,
  signInTestCustomer,
  type TestUser,
} from "./support/users";

// Outside a request there is no cookie or header store; the stores below take their clients directly.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
}));

const { draftStore } = await import("@/features/project-editor/service");
const { removeDraft, saveAdminStep, saveStep, sendProject, startDraft } =
  await import("@/features/project-editor/draft-service");
const { createDraftSchema, createMyDraftSchema, saveDraftAdminSchema, saveDraftStepSchema } =
  await import("@/features/project-editor/draft-schemas");
const { readProjectForEdit } = await import("@/features/project-editor/queries");
const { createSweepStore } = await import("@/features/media/service");
const { ActionError } = await import("@/server/actions/normalise-error");

const RUN = randomUUID().slice(0, 8);

async function failureOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    if (error instanceof ActionError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

describe("IT-project-drafts: the stepped flow against a real database (ADR-254)", () => {
  const admin = adminClient();
  let staff: TestUser;
  let builder: TestUser;
  let builderId: string;
  const projectIds: string[] = [];

  const asBuilder = () => draftStore(builder.client, "builder");

  const start = async (name: string) => {
    const done = await startDraft(
      asBuilder(),
      createMyDraftSchema.parse({
        idempotencyKey: randomUUID(),
        name: `${name} ${RUN}`,
        city: "Chennai",
        locality: "Integration Test Locality",
      }),
    );
    projectIds.push(done.projectId);
    return done;
  };

  const save = (projectId: string, step: string, boxes: Record<string, unknown>) =>
    saveStep(asBuilder(), saveDraftStepSchema.parse({ step, projectId, ...boxes }), []);

  const row = async (projectId: string) => {
    const { data, error } = await admin.from("projects").select("*").eq("id", projectId).single();
    if (error) throw new Error(`Could not read the project (${error.code})`);
    return data;
  };

  beforeAll(async () => {
    staff = await signInTestAdmin();
    builder = await signInTestCustomer();
    await grantRole(builder.userId, "builder");
    builderId = await createBuilderRecord(builder.userId, { active: true });
  });

  afterAll(async () => {
    await admin.from("projects").delete().in("id", projectIds);
    await removeTestUser();
    await removeTestAdmin();
  });

  it("starts a draft, saves it step by step, and sends it only when it is complete", async () => {
    const draft = await start("Flow");
    expect(draft).toMatchObject({ moderation: "draft", slug: `flow-${RUN}-chennai` });
    expect(await row(draft.projectId)).toMatchObject({ builder_id: builderId, project_type: null });

    await save(draft.projectId, "type", {
      projectType: "residential",
      propertyType: "apartment",
      saleType: "resale",
    });
    await save(draft.projectId, "price", {
      price: "7800000",
      priceType: "basic",
      bhkOptions: [2, 3],
    });

    const early = await failureOf(() => sendProject(asBuilder(), draft.projectId, []));
    expect(early.fieldErrors).toHaveProperty("projectStatus");

    await save(draft.projectId, "status", {
      projectStatus: "ready_to_move",
      reraStatus: "not_applicable",
      reraNotApplicableReason: "Below the size that needs registration.",
    });
    await sendProject(asBuilder(), draft.projectId, []);
    expect(await row(draft.projectId)).toMatchObject({
      moderation: "pending",
      published: false,
      price: 7800000,
      bhk_options: [2, 3],
      sale_type: "resale",
    });

    // A sent project is no longer a draft: neither saved by step nor deleted here.
    const after = await failureOf(() => save(draft.projectId, "price", { price: "1" }));
    expect(after.code).toBe("CONFLICT");
    const gone = await failureOf(() => removeDraft(asBuilder(), draft.projectId));
    expect(gone.code).toBe("CONFLICT");
  });

  it("changes a plot into an apartment without breaking a database check", async () => {
    const draft = await start("Switch");
    await save(draft.projectId, "type", { projectType: "residential", propertyType: "plot" });
    await save(draft.projectId, "price", { areaMinSqft: "600", areaMaxSqft: "900" });
    await save(draft.projectId, "type", { propertyType: "apartment", plotStatus: "" });
    expect(await row(draft.projectId)).toMatchObject({
      property_type: "apartment",
      area_min_sqft: null,
      area_max_sqft: null,
    });
    await removeDraft(asBuilder(), draft.projectId);
  });

  it("holds the draft cap, and lets the admin start and delete a draft for the builder", async () => {
    const first = await start("Cap one");
    const second = await start("Cap two");
    const third = await failureOf(() => start("Cap three"));
    expect(third).toMatchObject({ code: "FORBIDDEN", reason: "DRAFT_LIMIT" });
    await removeDraft(asBuilder(), first.projectId);

    const store = draftStore(staff.client, "admin");
    const made = await startDraft(
      store,
      createDraftSchema.parse({
        idempotencyKey: randomUUID(),
        builderId,
        name: `Admin draft ${RUN}`,
        city: "Chennai",
        locality: "Integration Test Locality",
      }),
    );
    projectIds.push(made.projectId);
    expect(await row(made.projectId)).toMatchObject({
      builder_id: builderId,
      moderation: "draft",
    });
    await removeDraft(store, made.projectId);
    await removeDraft(asBuilder(), second.projectId);
  });

  it("keeps the Admin step's boxes on a draft that is not complete, and only the admin may write them (ADR-256)", async () => {
    const draft = await start("Admin boxes");
    const { data: form, error: formError } = await admin
      .from("forms")
      .insert({ name: `Draft form ${RUN}`, slug: `draft-form-${RUN}`, kind: "enquiry" })
      .select("id")
      .single();
    if (formError || !form) throw new Error("Could not make a form");
    const asAdmin = draftStore(staff.client, "admin");
    const boxes = {
      projectId: draft.projectId,
      slug: `admin-boxes-omr-${RUN}`,
      seoTitle: "Admin boxes, OMR",
      seoDescription: "Apartments by the sea.",
      formId: form.id,
      priceTrends: [{ month: "2026-10", pricePerSqft: 6200 }],
    };

    // Save: the draft has no price or status, and the boxes are kept all the same.
    await saveAdminStep(asAdmin, saveDraftAdminSchema.parse(boxes));
    expect(await row(draft.projectId)).toMatchObject({
      moderation: "draft",
      price: null,
      project_status: null,
      slug: boxes.slug,
      seo_title: "Admin boxes, OMR",
      seo_description: "Apartments by the sea.",
      form_id: form.id,
    });

    // Reload: what the wizard opens with.
    const reopened = await readProjectForEdit(staff.client, "admin", draft.projectId);
    expect(reopened).toMatchObject({
      slug: boxes.slug,
      seoTitle: "Admin boxes, OMR",
      seoDescription: "Apartments by the sea.",
      formId: form.id,
      trends: [{ month: "2026-10", pricePerSqft: 6200 }],
    });

    // A box left out stays, and a blank one is emptied.
    await saveAdminStep(
      asAdmin,
      saveDraftAdminSchema.parse({ projectId: draft.projectId, seoTitle: "" }),
    );
    expect(await row(draft.projectId)).toMatchObject({
      seo_title: null,
      seo_description: "Apartments by the sea.",
      form_id: form.id,
    });

    // A page address another project has is still refused.
    const other = await start("Admin boxes other");
    const taken = await failureOf(() =>
      saveAdminStep(
        asAdmin,
        saveDraftAdminSchema.parse({ projectId: other.projectId, slug: boxes.slug }),
      ),
    );
    expect(taken.fieldErrors).toHaveProperty("slug");

    // Refusal: the builder, whose draft it is, cannot write any of the boxes, through the service or the table.
    for (const attempt of [
      { seoTitle: "Mine" },
      { seoDescription: "Mine" },
      { formId: form.id },
      { priceTrends: [{ month: "2026-11", pricePerSqft: 100 }] },
    ]) {
      const refused = await failureOf(() =>
        saveAdminStep(
          asBuilder(),
          saveDraftAdminSchema.parse({ projectId: other.projectId, ...attempt }),
        ),
      );
      expect(refused.code).toBe("FORBIDDEN");
    }
    const direct = await builder.client
      .from("projects")
      .update({ seo_title: "Mine" })
      .eq("id", other.projectId);
    expect(direct.error?.message).toContain("projects.seo_admin_only");
    expect(await row(other.projectId)).toMatchObject({ seo_title: null, form_id: null });
    expect(await readProjectForEdit(staff.client, "admin", other.projectId)).toMatchObject({
      trends: [],
    });

    await removeDraft(asBuilder(), other.projectId);
    await removeDraft(asBuilder(), draft.projectId);
    await admin.from("forms").delete().eq("id", form.id);
  });

  it("lists a deleted draft's files for the sweep, and no file of a project that exists", async () => {
    const kept = await start("Files kept");
    const dropped = await start("Files dropped");
    const paths = [kept, dropped].map((draft) => `${draft.projectId}/cover.png`);
    const png = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], {
      type: "image/png",
    });
    for (const path of paths) {
      const { error } = await builder.client.storage.from("project-media").upload(path, png);
      expect(error).toBeNull();
    }
    await removeDraft(asBuilder(), dropped.projectId);

    const sweep = createSweepStore(randomUUID());
    const listed = await sweep.listOrphanProjectFiles(0, 500);
    expect(listed).toContain(paths[1]);
    expect(listed).not.toContain(paths[0]);

    await sweep.removeProjectFiles([paths[1] ?? ""]);
    expect(await sweep.listOrphanProjectFiles(0, 500)).not.toContain(paths[1]);
    await admin.storage.from("project-media").remove([paths[0] ?? ""]);
  });
});
