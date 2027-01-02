import { describe, expect, it } from "vitest";
import { ActionError } from "@/server/actions/normalise-error";
import { createMyDraftSchema, saveDraftAdminSchema, saveDraftStepSchema } from "../draft-schemas";
import {
  draftSlugBase,
  removeDraft,
  saveAdminStep,
  saveStep,
  sendProject,
  startDraft,
  type DraftStore,
} from "../draft-service";
import { mapProjectError, type ProjectDone, type ProjectRow } from "../project-service";
import { toProjectEditView, type ProjectDbRow, type ProjectEditView } from "../view";

const PROJECT = "00000000-0000-4000-a000-000000000001";
const KEY = "00000000-0000-4000-8000-000000000001";
const PLACE = { name: "Kadal Vista", city: "Chennai", locality: "OMR Navalur" };

const stored = (change: Partial<ProjectDbRow> = {}): ProjectEditView =>
  toProjectEditView(
    {
      id: PROJECT,
      name: "Kadal Vista",
      updated_at: "2026-12-01T08:00:00.000Z",
      slug: "kadal-vista-chennai",
      builder_id: "00000000-0000-4000-b000-000000000001",
      project_type: "residential",
      property_type: "apartment",
      project_status: "ready_to_move",
      offer_type: null,
      sale_type: "new",
      plot_status: null,
      villa_type: null,
      price: 7800000,
      price_type: "basic",
      area_min_sqft: null,
      area_max_sqft: null,
      bhk_options: [2, 3],
      land_area_acres: null,
      tower_count: 2,
      floor_count: 7,
      possession_date: null,
      contact_phone: null,
      city: "Chennai",
      locality: "OMR Navalur",
      address: null,
      latitude: null,
      longitude: null,
      advantages: [],
      nearby: [],
      rera_applicable: false,
      rera_status: "not_applicable",
      rera_number: null,
      rera_not_applicable_reason: "Below the size that needs registration.",
      description: "By the sea.",
      specifications: null,
      amenities: [],
      seo_title: null,
      seo_description: null,
      images: [`${PROJECT}/a.webp`],
      floor_plans: [],
      elevations: [],
      plot_images: [],
      videos: [],
      brochure_path: null,
      form_id: null,
      moderation: "draft",
      published: false,
      featured: false,
      rejection_reason: null,
      ...change,
    },
    [],
  );

function fakeStore(project: ProjectEditView | null = stored(), takenSlugs: string[] = []) {
  const inserted: { row: ProjectRow; builderId: string | undefined }[] = [];
  const updated: ProjectRow[] = [];
  const calls: string[] = [];
  const trends: { month: string; price_per_sqft: number }[] = [];
  const done = (slug: string): ProjectDone => ({
    projectId: PROJECT,
    slug,
    previousSlug: null,
    moderation: "draft",
    previousModeration: null,
  });
  const free = (slug: string | undefined) => {
    if (slug && takenSlugs.includes(slug)) {
      throw mapProjectError({ code: "23505", message: "projects_slug_key" });
    }
  };
  const store: DraftStore = {
    insert: async (row, builderId) => {
      free(row.slug);
      inserted.push({ row, builderId });
      return done(row.slug);
    },
    update: async (_id, row) => {
      free(row.slug);
      updated.push(row);
      return done(row.slug ?? "kadal-vista-chennai");
    },
    saveTrends: async (_id, rows) => {
      trends.push(...rows);
    },
    read: async () => project,
    remove: async () => {
      calls.push("remove");
      return true;
    },
    submit: async () => {
      calls.push("submit");
      return "kadal-vista-chennai";
    },
  };
  return { store, inserted, updated, calls, trends };
}

const failure = async (run: Promise<unknown>): Promise<ActionError> => {
  const error = await run.then(
    () => null,
    (thrown: unknown) => thrown,
  );
  if (!(error instanceof ActionError)) throw new Error("expected an ActionError");
  return error;
};

const step = (name: string, boxes: Record<string, unknown>) =>
  saveDraftStepSchema.parse({ step: name, projectId: PROJECT, ...boxes });

describe("UT-draft-service: starting a draft (ADR-254)", () => {
  it("writes a draft with the address made from the name and city, and empty choices as empty", async () => {
    const { store, inserted } = fakeStore();
    await startDraft(store, createMyDraftSchema.parse({ idempotencyKey: KEY, ...PLACE }));
    expect(inserted[0]?.builderId).toBeUndefined();
    expect(inserted[0]?.row).toMatchObject({
      ...PLACE,
      slug: "kadal-vista-chennai",
      moderation: "draft",
      project_type: null,
      property_type: null,
      project_status: null,
      price_type: null,
      rera_status: "not_applicable",
      rera_applicable: false,
    });
  });

  it("adds a short tail when the address is taken", async () => {
    const { store, inserted } = fakeStore(stored(), ["kadal-vista-chennai"]);
    await startDraft(store, createMyDraftSchema.parse({ idempotencyKey: KEY, ...PLACE }));
    expect(inserted[0]?.row.slug).toMatch(/^kadal-vista-chennai-[0-9a-f]{4}$/);
  });

  it("still gives an address to a name with no Latin letters", () => {
    expect(draftSlugBase("கடல்", "")).toBe("project");
    expect(draftSlugBase("A".repeat(200), "Chennai").length).toBeLessThanOrEqual(80);
  });

  it("says when the builder has no room for another draft", () => {
    expect(mapProjectError({ message: "projects.draft_limit" })).toMatchObject({
      code: "FORBIDDEN",
      reason: "DRAFT_LIMIT",
    });
  });
});

describe("UT-draft-service: saving a step (ADR-254)", () => {
  it("writes the step's columns and leaves the rest alone", async () => {
    const { store, updated } = fakeStore();
    await saveStep(store, step("price", { price: "8100000" }), []);
    expect(updated[0]).toMatchObject({ price: 8100000, price_type: "basic", bhk_options: [2, 3] });
    for (const column of ["name", "slug", "description", "images", "project_type", "moderation"]) {
      expect(updated[0]).not.toHaveProperty(column);
    }
  });

  it("empties what a changed answer no longer allows (ADR-148)", async () => {
    const { store, updated } = fakeStore();
    await saveStep(store, step("type", { propertyType: "plot" }), []);
    expect(updated[0]).toMatchObject({
      property_type: "plot",
      bhk_options: [],
      tower_count: null,
      floor_count: null,
    });
  });

  it("drops a property type and price type that no longer fit", async () => {
    const { store, updated } = fakeStore();
    await saveStep(store, step("type", { projectType: "commercial", offerType: "rent" }), []);
    expect(updated[0]).toMatchObject({
      project_type: "commercial",
      property_type: null,
      price_type: null,
    });
  });

  it("empties a new launch status when the draft becomes a resale (ADR-275)", async () => {
    const { store, updated } = fakeStore(
      stored({ project_status: "new_launch", possession_date: "2027-06-01" }),
    );
    await saveStep(store, step("type", { saleType: "resale" }), []);
    expect(updated[0]).toMatchObject({
      sale_type: "resale",
      project_status: null,
      possession_date: null,
    });
  });

  it("writes only the media it was sent", async () => {
    const { store, updated } = fakeStore();
    await saveStep(store, step("media", { floorPlans: [`${PROJECT}/plan.webp`] }), []);
    expect(updated[0]?.floor_plans).toEqual([`${PROJECT}/plan.webp`]);
    expect(updated[0]).not.toHaveProperty("images");
    expect(updated[0]?.description).toBe("By the sea.");
  });

  it("remakes a made address on a rename, and keeps one the admin chose", async () => {
    const made = fakeStore();
    await saveStep(made.store, step("place", { ...PLACE, name: "Kadal Sky" }), []);
    expect(made.updated[0]?.slug).toBe("kadal-sky-chennai");

    const chosen = fakeStore(stored({ slug: "my-own-address" }));
    await saveStep(chosen.store, step("place", { ...PLACE, name: "Kadal Sky" }), []);
    expect(chosen.updated[0]?.slug).toBe("my-own-address");
  });

  it("refuses a project that is not a draft, or not found", async () => {
    const live = fakeStore(stored({ moderation: "approved" }));
    expect(await failure(saveStep(live.store, step("price", {}), []))).toMatchObject({
      code: "CONFLICT",
    });
    expect(await failure(removeDraft(live.store, PROJECT))).toMatchObject({ code: "CONFLICT" });
    const gone = fakeStore(null);
    expect(await failure(saveStep(gone.store, step("price", {}), []))).toMatchObject({
      code: "NOT_FOUND",
    });
    expect([...live.updated, ...live.calls, ...gone.calls]).toEqual([]);
  });
});

const adminStep = (boxes: Record<string, unknown>) =>
  saveDraftAdminSchema.parse({ projectId: PROJECT, ...boxes });

describe("UT-draft-service: saving the Admin step of a draft (ADR-256)", () => {
  it("saves the address, title, description, form and trends of a draft that is not complete", async () => {
    // No price, no status: the draft would not pass the long form.
    const { store, updated, trends } = fakeStore(stored({ price: null, project_status: null }));
    const form = "00000000-0000-4000-8000-0000000000f1";
    const done = await saveAdminStep(
      store,
      adminStep({
        slug: "kadal-vista-omr",
        seoTitle: "Kadal Vista, OMR",
        seoDescription: "Apartments by the sea.",
        formId: form,
        priceTrends: [{ month: "2026-10", pricePerSqft: "6200" }],
      }),
    );
    expect(done.projectId).toBe(PROJECT);
    expect(updated).toEqual([
      {
        slug: "kadal-vista-omr",
        seo_title: "Kadal Vista, OMR",
        seo_description: "Apartments by the sea.",
        form_id: form,
      },
    ]);
    expect(trends).toEqual([{ month: "2026-10-01", price_per_sqft: 6200 }]);
  });

  it("leaves a box it was not sent, and empties a blank one", async () => {
    const { store, updated, trends } = fakeStore();
    await saveAdminStep(store, adminStep({ seoTitle: "", formId: "" }));
    expect(updated).toEqual([{ seo_title: null, form_id: null }]);
    expect(trends).toEqual([]);
  });

  it("saves only the trends, and clears them with an empty list", async () => {
    const { store, updated, trends } = fakeStore();
    const done = await saveAdminStep(store, adminStep({ priceTrends: [] }));
    expect(updated).toEqual([]);
    expect(trends).toEqual([]);
    expect(done).toMatchObject({ projectId: PROJECT, slug: "kadal-vista-chennai" });
  });

  it("still says when the page address is taken, and writes no trends then", async () => {
    const { store, trends } = fakeStore(stored(), ["kadal-vista-omr"]);
    const error = await failure(
      saveAdminStep(
        store,
        adminStep({
          slug: "kadal-vista-omr",
          priceTrends: [{ month: "2026-10", pricePerSqft: 6200 }],
        }),
      ),
    );
    expect(error).toMatchObject({
      code: "VALIDATION",
      fieldErrors: { slug: [{ key: "validation.slugTaken" }] },
    });
    expect(trends).toEqual([]);
  });

  it("checks what it is given as the long form does", () => {
    expect(
      saveDraftAdminSchema.safeParse({ projectId: PROJECT, slug: "Bad Address" }).success,
    ).toBe(false);
    expect(saveDraftAdminSchema.safeParse({ projectId: PROJECT, slug: "" }).success).toBe(false);
    expect(
      saveDraftAdminSchema.safeParse({ projectId: PROJECT, seoTitle: "x".repeat(500) }).success,
    ).toBe(false);
    expect(
      saveDraftAdminSchema.safeParse({
        projectId: PROJECT,
        priceTrends: [
          { month: "2026-10", pricePerSqft: 6200 },
          { month: "2026-10", pricePerSqft: 6300 },
        ],
      }).success,
    ).toBe(false);
  });

  it("refuses a project that is not a draft, or not found", async () => {
    const live = fakeStore(stored({ moderation: "approved" }));
    expect(await failure(saveAdminStep(live.store, adminStep({ seoTitle: "x" })))).toMatchObject({
      code: "CONFLICT",
    });
    const gone = fakeStore(null);
    expect(await failure(saveAdminStep(gone.store, adminStep({ seoTitle: "x" })))).toMatchObject({
      code: "NOT_FOUND",
    });
    expect([...live.updated, ...live.trends, ...gone.updated]).toEqual([]);
  });
});

describe("UT-draft-service: deleting and sending (ADR-254)", () => {
  const box = {
    id: "vastu",
    label: "Vastu",
    required: true,
    appliesTo: [],
    on: true,
  };

  it("deletes a draft", async () => {
    const { store, calls } = fakeStore();
    await expect(removeDraft(store, PROJECT)).resolves.toEqual({ projectId: PROJECT });
    expect(calls).toEqual(["remove"]);
  });

  it("sends a complete draft, or a rejected project", async () => {
    for (const moderation of ["draft", "rejected"]) {
      const { store, calls } = fakeStore(stored({ moderation }));
      await expect(sendProject(store, PROJECT, [])).resolves.toEqual({
        projectId: PROJECT,
        slug: "kadal-vista-chennai",
      });
      expect(calls).toEqual(["submit"]);
    }
  });

  it("names every missing box, the extra ones too, and sends nothing", async () => {
    const { store, calls } = fakeStore(stored({ price: null, project_status: null }));
    const error = await failure(sendProject(store, PROJECT, [box]));
    expect(error.code).toBe("VALIDATION");
    expect(Object.keys(error.fieldErrors ?? {}).sort()).toEqual([
      "extraFields.vastu",
      "price",
      "projectStatus",
    ]);
    expect(calls).toEqual([]);
  });

  it("refuses a project that was already sent", async () => {
    const { store } = fakeStore(stored({ moderation: "pending" }));
    expect(await failure(sendProject(store, PROJECT, []))).toMatchObject({ code: "CONFLICT" });
  });

  it("puts the database's missing fields on their boxes", () => {
    expect(
      mapProjectError({ message: "project.incomplete", details: "price,area,rera_reason" }),
    ).toMatchObject({
      code: "VALIDATION",
      fieldErrors: {
        price: [{ key: "validation.required" }],
        areaMinSqft: [{ key: "validation.required" }],
        reraNotApplicableReason: [{ key: "validation.required" }],
      },
    });
  });
});
