import { describe, expect, it } from "vitest";
import {
  completeProjectSchema,
  createDraftSchema,
  createMyDraftSchema,
  saveDraftStepSchema,
} from "../draft-schemas";
import { DRAFT_STEPS, STEP_OF } from "../draft-steps";

const PROJECT = "00000000-0000-4000-a000-000000000001";
const KEY = "00000000-0000-4000-8000-000000000001";
const place = { name: "Kadal Vista", city: "Chennai", locality: "OMR Navalur" };

const problems = (result: {
  success: boolean;
  error?: { issues: { path: PropertyKey[]; message: string }[] };
}) =>
  result.success
    ? []
    : (result.error?.issues ?? []).map((issue) => `${String(issue.path[0])}:${issue.message}`);

describe("UT-draft-schemas: a new draft (ADR-254)", () => {
  it("asks for the name, the city and the locality, and nothing else about the project", () => {
    expect(createMyDraftSchema.safeParse({ idempotencyKey: KEY, ...place }).success).toBe(true);
    for (const box of ["name", "city", "locality"]) {
      const result = createMyDraftSchema.safeParse({ idempotencyKey: KEY, ...place, [box]: "" });
      expect(result.success).toBe(false);
    }
    expect(createMyDraftSchema.safeParse(place).success).toBe(false);
  });

  it("makes the admin name the builder, and never takes a status or a builder from a builder", () => {
    expect(createDraftSchema.safeParse({ idempotencyKey: KEY, ...place }).success).toBe(false);
    const parsed = createMyDraftSchema.parse({
      idempotencyKey: KEY,
      ...place,
      builderId: PROJECT,
      moderation: "approved",
      published: true,
    });
    expect(parsed).not.toHaveProperty("builderId");
    expect(parsed).not.toHaveProperty("moderation");
    expect(parsed).not.toHaveProperty("published");
  });

  it("refuses a property type that does not fit and half of the map pin", () => {
    const result = createMyDraftSchema.safeParse({
      idempotencyKey: KEY,
      ...place,
      projectType: "residential",
      propertyType: "office",
      latitude: "12.9",
    });
    expect(problems(result)).toEqual([
      "propertyType:validation.invalid",
      "longitude:validation.coordinatesTogether",
    ]);
  });
});

describe("UT-draft-schemas: saving a step is lenient (ADR-254)", () => {
  const step = (name: string, boxes: Record<string, unknown> = {}) =>
    saveDraftStepSchema.safeParse({ step: name, projectId: PROJECT, ...boxes });

  it("lets every step but the place one be saved empty or blank", () => {
    for (const name of ["type", "price", "status", "media"]) {
      expect(step(name).success, name).toBe(true);
    }
    expect(step("price", { price: "", priceType: "" }).data).toMatchObject({
      price: null,
      priceType: null,
    });
  });

  it("checks what is given", () => {
    expect(problems(step("price", { price: "a lot" }))).toEqual(["price:validation.numberInvalid"]);
    expect(problems(step("price", { areaMinSqft: "900" }))).toEqual([
      "areaMaxSqft:validation.required",
    ]);
    expect(problems(step("price", { areaMinSqft: "900", areaMaxSqft: "800" }))).toEqual([
      "areaMaxSqft:validation.areaRange",
    ]);
    expect(
      problems(step("status", { reraStatus: "registered", reraNumber: "not a number" })),
    ).toEqual(["reraNumber:validation.reraFormat"]);
    expect(step("status", { reraStatus: "registered" }).success).toBe(true);
  });

  it("takes only files of this project's own folder", () => {
    expect(step("media", { images: [`${PROJECT}/a.webp`] }).success).toBe(true);
    expect(problems(step("media", { images: [`${KEY}/a.webp`] }))).toEqual([
      "images:validation.invalid",
    ]);
  });

  it("refuses an unknown step and drops a box of another step", () => {
    expect(step("review").success).toBe(false);
    expect(step("price", { name: "Other", moderation: "approved" }).data).toEqual({
      step: "price",
      projectId: PROJECT,
    });
  });

  it("names a step for every box of the strict schema", () => {
    for (const box of Object.keys(completeProjectSchema.shape)) {
      if (box.startsWith("seo")) continue;
      expect(DRAFT_STEPS, box).toContain(STEP_OF[box]);
    }
  });
});
