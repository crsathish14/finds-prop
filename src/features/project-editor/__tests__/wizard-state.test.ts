import { describe, expect, it } from "vitest";
import { EMPTY_PROJECT_VALUES } from "../form";
import { STEP_OF } from "../draft-steps";
import type { ExtraBox } from "../extra-fields";
import { toProjectEditView, type ProjectDbRow } from "../view";
import {
  BOXES_OF_STEP,
  STEP_OF_BOX,
  WIZARD_STEPS,
  LATER_STEPS,
  boxesOfStep,
  lostByChange,
  openingStep,
  parseStep,
  problemsOfStep,
  startingValues,
  stepHasAnswers,
  stepsOf,
  stepsWithProblems,
} from "../wizard-state";

const stored = (change: Partial<ProjectDbRow> = {}) =>
  toProjectEditView(
    {
      id: "00000000-0000-4000-a000-000000000001",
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
      possession_date: null,
      contact_phone: null,
      city: "Chennai",
      locality: "OMR Navalur",
      address: null,
      latitude: null,
      longitude: null,
      advantages: [],
      nearby: [],
      rera_applicable: true,
      rera_status: "registered",
      rera_number: "TN/29/Building/0123/2026",
      rera_not_applicable_reason: null,
      description: null,
      specifications: null,
      amenities: [],
      seo_title: null,
      seo_description: null,
      images: [],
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

describe("UT-wizard-state: the steps of the builder's project flow (builder posting plan PR 5)", () => {
  it("has the six steps for a builder and the admin's step before the review for the team", () => {
    expect(stepsOf(false)).toEqual(["type", "place", "price", "status", "media", "review"]);
    expect(stepsOf(true)).toEqual(["type", "place", "price", "status", "media", "admin", "review"]);
    expect(WIZARD_STEPS.at(-1)).toBe("review");
  });

  it("puts every box on the step the server saves it with (STEP_OF), apart from the admin's", () => {
    for (const [step, boxes] of Object.entries(BOXES_OF_STEP)) {
      for (const box of boxes) {
        expect(STEP_OF[box], box).toBe(step);
        expect(STEP_OF_BOX[box], box).toBe(step);
      }
    }
    for (const box of ["builderId", "slug", "seoTitle", "seoDescription"] as const) {
      expect(STEP_OF_BOX[box]).toBe("admin");
    }
  });

  it("sends only the boxes of one step", () => {
    const values = { ...EMPTY_PROJECT_VALUES, name: "Kadal Vista", city: "Chennai", price: "100" };
    expect(Object.keys(boxesOfStep("place", values))).toEqual([...BOXES_OF_STEP.place]);
    expect(boxesOfStep("place", values)).toMatchObject({ name: "Kadal Vista", city: "Chennai" });
    expect(boxesOfStep("price", values)).not.toHaveProperty("name");
  });

  it("opens only a step the person may open", () => {
    expect(parseStep("price", stepsOf(false))).toBe("price");
    expect(parseStep("admin", stepsOf(false))).toBeNull();
    expect(parseStep("admin", stepsOf(true))).toBe("admin");
    expect(parseStep("nonsense", stepsOf(true))).toBeNull();
    expect(parseStep(undefined, stepsOf(true))).toBeNull();
  });

  it("names the problems of one step only", () => {
    const values = { ...EMPTY_PROJECT_VALUES };
    expect(Object.keys(problemsOfStep("type", values, { needsBuilder: false }))).toEqual([
      "projectType",
      "propertyType",
    ]);
    expect(problemsOfStep("place", values, { needsBuilder: false })).toMatchObject({
      name: "name",
      city: "city",
      locality: "locality",
    });
    expect(problemsOfStep("media", values, { needsBuilder: false })).toEqual({});
    expect(problemsOfStep("admin", values, { needsBuilder: true })).toEqual({
      builderId: "builder",
    });
  });

  it("lists the steps that hold problems in step order, and puts a missing extra box on the media step", () => {
    expect(stepsWithProblems({ price: "price", name: "name" }, [])).toEqual(["place", "price"]);
    expect(stepsWithProblems({}, ["extra-1"])).toEqual(["media"]);
  });

  it("says a later step has answers only when a box differs from a new project's own start (ADR-256)", () => {
    expect(LATER_STEPS).toEqual(["price", "status", "media"]);
    for (const step of LATER_STEPS) expect(stepHasAnswers(step, EMPTY_PROJECT_VALUES)).toBe(false);
    const filled = { ...EMPTY_PROJECT_VALUES, price: "7800000", reraStatus: "applied" as const };
    expect(stepHasAnswers("price", filled)).toBe(true);
    expect(stepHasAnswers("status", filled)).toBe(true);
    expect(stepHasAnswers("media", filled)).toBe(false);
    expect(stepHasAnswers("media", { ...filled, amenities: ["Gym"] })).toBe(true);
  });
});

describe("UT-wizard-state: where a project opens", () => {
  const extraBoxes: ExtraBox[] = [];

  it("opens a new project on the first step", () => {
    expect(openingStep({ requested: "price", project: null, admin: false, extraBoxes })).toBe(
      "price",
    );
    expect(openingStep({ requested: undefined, project: null, admin: false, extraBoxes })).toBe(
      "type",
    );
  });

  it("opens the step the address asks for", () => {
    expect(openingStep({ requested: "media", project: stored(), admin: false, extraBoxes })).toBe(
      "media",
    );
  });

  it("opens a draft on its first step with something missing", () => {
    const draft = stored({ price: null, price_type: null });
    expect(openingStep({ requested: undefined, project: draft, admin: false, extraBoxes })).toBe(
      "price",
    );
    const early = stored({ project_type: null, property_type: null });
    expect(openingStep({ requested: "bogus", project: early, admin: false, extraBoxes })).toBe(
      "type",
    );
  });

  it("opens a complete draft on the review, and a project that was sent on the first step", () => {
    expect(openingStep({ requested: undefined, project: stored(), admin: false, extraBoxes })).toBe(
      "review",
    );
    expect(
      openingStep({
        requested: undefined,
        project: stored({ moderation: "approved" }),
        admin: false,
        extraBoxes,
      }),
    ).toBe("type");
  });

  it("counts a required extra box with no answer as missing on the media step", () => {
    const required: ExtraBox[] = [
      { id: "parking", label: "Parking", required: true, appliesTo: [], on: true },
    ];
    expect(
      openingStep({ requested: undefined, project: stored(), admin: false, extraBoxes: required }),
    ).toBe("media");
  });

  it("starts a new project with nothing typed and a saved one with what is stored", () => {
    expect(startingValues(null)).toBe(EMPTY_PROJECT_VALUES);
    expect(startingValues(stored()).name).toBe("Kadal Vista");
  });
});

describe("UT-wizard-state: what changing a first answer would empty", () => {
  const apartment = {
    ...EMPTY_PROJECT_VALUES,
    projectType: "residential",
    propertyType: "apartment",
  };

  it("names the BHK options, the towers and floors and a price type that no longer fit", () => {
    const values = {
      ...apartment,
      bhkOptions: [2, 3],
      towerCount: "2",
      floorCount: "10",
      priceType: "per_sqft",
    };
    expect(lostByChange(values, "propertyType", "plot")).toEqual(["bhk", "towers"]);
  });

  it("names the area range when the kind stops needing one, and the deposit when it stops being for rent", () => {
    const office = {
      ...EMPTY_PROJECT_VALUES,
      projectType: "commercial",
      propertyType: "office",
      offerType: "rent",
      areaMinSqft: "500",
      areaMaxSqft: "900",
      securityDeposit: "100000",
      priceType: "rent_per_month",
    };
    expect(lostByChange(office, "projectType", "residential")).toContain("area");
    expect(lostByChange(office, "offerType", "sale")).toEqual(["rent", "priceType"]);
  });

  it("names the project status a resale cannot keep (ADR-275)", () => {
    const launch = { ...apartment, offerType: "sale", projectStatus: "new_launch" };
    expect(lostByChange(launch, "saleType", "resale")).toContain("status");
    expect(lostByChange(launch, "saleType", "new")).toEqual([]);
  });

  it("names nothing when nothing typed would be lost", () => {
    expect(lostByChange(apartment, "propertyType", "villa")).toEqual([]);
    expect(lostByChange(EMPTY_PROJECT_VALUES, "projectType", "commercial")).toEqual([]);
  });
});
