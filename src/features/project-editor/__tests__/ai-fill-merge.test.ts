import { describe, expect, it } from "vitest";
import { EMPTY_PROJECT_VALUES } from "../form";
import { mergeFillIntoDraft } from "../ai-fill-merge";

const draft = (change: Partial<typeof EMPTY_PROJECT_VALUES> = {}) => ({
  ...EMPTY_PROJECT_VALUES,
  projectType: "residential",
  propertyType: "apartment",
  offerType: "sale",
  name: "Kadal Vista",
  city: "Chennai",
  locality: "OMR Navalur",
  ...change,
});

describe("UT-ai-fill-merge: a fill-in of a draft that already has answers (builder posting plan section 4)", () => {
  it("fills the empty boxes and marks them", () => {
    const result = mergeFillIntoDraft(draft(), {
      values: { price: "7800000", priceType: "basic", description: "A gated community." },
      marks: ["price", "priceType", "description"],
    });
    expect(result.values).toMatchObject({
      price: "7800000",
      priceType: "basic",
      description: "A gated community.",
    });
    expect(result.added).toEqual(["price", "priceType", "description"]);
    expect(result.kept).toBe(0);
  });

  it("never changes a box that already has an answer, and counts what it left alone", () => {
    const result = mergeFillIntoDraft(draft({ price: "5000000", priceType: "basic" }), {
      values: { price: "9000000", name: "Other Name", locality: "OMR Navalur", description: "New" },
      marks: ["price", "name", "locality", "description"],
    });
    expect(result.values.price).toBe("5000000");
    expect(result.values.name).toBe("Kadal Vista");
    expect(result.added).toEqual(["description"]);
    // The price and the name differ and were kept; the locality is the same answer, so nothing was left out.
    expect(result.kept).toBe(2);
  });

  it("fills an empty list but never adds to a list that has items", () => {
    const empty = mergeFillIntoDraft(draft(), {
      values: { amenities: ["Lift", "Park"] },
      marks: ["amenities"],
    });
    expect(empty.values.amenities).toEqual(["Lift", "Park"]);
    const full = mergeFillIntoDraft(draft({ amenities: ["Gym"] }), {
      values: { amenities: ["Lift", "Park"] },
      marks: ["amenities"],
    });
    expect(full.values.amenities).toEqual(["Gym"]);
    expect(full.added).toEqual([]);
    expect(full.kept).toBe(1);
  });

  it("treats the starting 'not applicable' RERA status as unanswered until a reason is given", () => {
    const fresh = mergeFillIntoDraft(draft(), {
      values: { reraStatus: "registered", reraNumber: "TN/29/Building/0123/2026" },
      marks: ["reraStatus", "reraNumber"],
    });
    expect(fresh.values.reraStatus).toBe("registered");
    expect(fresh.values.reraNumber).toBe("TN/29/Building/0123/2026");
    const answered = mergeFillIntoDraft(
      draft({ reraStatus: "not_applicable", reraNotApplicableReason: "Small plot" }),
      {
        values: { reraStatus: "registered", reraNumber: "TN/29/Building/0123/2026" },
        marks: ["reraStatus", "reraNumber"],
      },
    );
    expect(answered.values.reraStatus).toBe("not_applicable");
    expect(answered.values.reraNumber).toBe("");
    expect(answered.added).toEqual([]);
  });

  it("does not put a RERA number on a project that says 'applied'", () => {
    const result = mergeFillIntoDraft(draft({ reraStatus: "applied" }), {
      values: { reraStatus: "registered", reraNumber: "TN/29/Building/0123/2026" },
      marks: ["reraStatus", "reraNumber"],
    });
    expect(result.values.reraStatus).toBe("applied");
    expect(result.values.reraNumber).toBe("");
  });

  it("drops a box that does not fit the draft's kind of project, as the form would", () => {
    // Bedrooms do not apply to a plot.
    const plot = draft({ propertyType: "plot", offerType: "sale" });
    const result = mergeFillIntoDraft(plot, {
      values: { bhkOptions: [2, 3], description: "Plots near the highway." },
      marks: ["bhkOptions", "description"],
    });
    expect(result.values.bhkOptions).toEqual([]);
    expect(result.added).toEqual(["description"]);
  });

  it("never loses an answer the builder gave, whatever the AI says about the kind of project", () => {
    const given = draft({
      projectStatus: "",
      possessionDate: "",
      price: "7800000",
      priceType: "basic",
    });
    const result = mergeFillIntoDraft(given, {
      values: { projectStatus: "ready_to_move" },
      marks: ["projectStatus"],
    });
    expect(result.values.price).toBe("7800000");
    expect(result.values.priceType).toBe("basic");
    expect(result.values.name).toBe("Kadal Vista");
  });

  it("returns the draft unchanged when the AI found nothing new", () => {
    const given = draft({ price: "7800000", priceType: "basic" });
    const result = mergeFillIntoDraft(given, { values: {}, marks: [] });
    expect(result.values).toEqual(given);
    expect(result.added).toEqual([]);
    expect(result.kept).toBe(0);
  });
});
