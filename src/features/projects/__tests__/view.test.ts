import { describe, expect, it } from "vitest";
import type { ProjectData, ProjectUnit, TrendPoint } from "../types";
import {
  bhkSizes,
  contactLinks,
  areaRange,
  developerInitials,
  orderUnits,
  priceOf,
  projectMetaDescription,
  reraReason,
  reraTag,
  specificationRows,
  specItems,
  trendFraction,
  trendLabelIndexes,
  trendScale,
  trendSeries,
  UNIT_BADGE_STATUS,
  unitsSummary,
  videoLinks,
} from "../view";

const project = (overrides: Partial<ProjectData> = {}): ProjectData => ({
  id: "00000000-0000-4000-8000-000000000001",
  slug: "kadal-vista",
  name: "Kadal Vista",
  developer: { id: "00000000-0000-4000-8000-0000000000aa", name: "Kadal Homes" },
  status: "under_construction",
  propertyType: "apartment",
  offerType: null,
  plotStatus: null,
  villaType: null,
  extraFields: {},
  price: 7_800_000,
  priceType: "basic",
  securityDeposit: null,
  maintenancePerMonth: null,
  areaMinSqft: null,
  areaMaxSqft: null,
  bhkOptions: [3, 2],
  landAreaAcres: 4.2,
  totalUnits: 320,
  possessionDate: "2028-12-31",
  contactPhone: "+914412345678",
  locality: "OMR Navalur",
  advantages: [],
  nearby: [],
  reraStatus: "registered",
  reraNumber: "TN/SAMPLE/0000",
  reraNotApplicableReason: null,
  description: null,
  specifications: null,
  amenities: [],
  images: [],
  floorPlans: [],
  videos: [],
  brochurePath: null,
  seoTitle: null,
  seoDescription: null,
  featured: false,
  units: [],
  unitCount: 320,
  availableCount: 184,
  trend: [],
  ...overrides,
});

const unit = (number: string, floor: number | null): ProjectUnit => ({
  number,
  floor,
  bhk: 2,
  areaSqft: 1000,
  facing: null,
  price: null,
  status: "available",
  floorPlanPath: null,
});

describe("UT-project-view: what the project pages show", () => {
  describe("bhkSizes", () => {
    it("lists each size once, smallest first, and drops 0", () => {
      expect(bhkSizes([3, 2, 3, 0, 4])).toEqual([2, 3, 4]);
      expect(bhkSizes([])).toEqual([]);
    });
  });

  describe("priceOf", () => {
    it("gives the one price with what it means", () => {
      expect(priceOf({ price: 8_500, priceType: "per_sqft" })).toEqual({
        rupees: 8_500,
        type: "per_sqft",
      });
      expect(priceOf({ price: 100, priceType: null })).toEqual({ rupees: 100, type: null });
    });
    it("gives nothing when no price, or only 0, is given", () => {
      expect(priceOf({ price: null, priceType: "basic" })).toBeNull();
      expect(priceOf({ price: 0, priceType: "basic" })).toBeNull();
    });
  });

  describe("areaRange", () => {
    it("gives the range smallest first, whatever order it is given in", () => {
      expect(areaRange({ areaMinSqft: 500, areaMaxSqft: 2500 })).toEqual({ min: 500, max: 2500 });
      expect(areaRange({ areaMinSqft: 2500, areaMaxSqft: 500 })).toEqual({ min: 500, max: 2500 });
    });
    it("gives nothing when an end is missing or is 0", () => {
      expect(areaRange({ areaMinSqft: 500, areaMaxSqft: null })).toBeNull();
      expect(areaRange({ areaMinSqft: null, areaMaxSqft: null })).toBeNull();
      expect(areaRange({ areaMinSqft: 0, areaMaxSqft: 500 })).toBeNull();
    });
  });

  describe("specItems", () => {
    it("lists the facts in the order of the UX", () => {
      expect(
        specItems(project({ areaMinSqft: 500, areaMaxSqft: 900 })).map((item) => item.key),
      ).toEqual([
        "price",
        "propertyType",
        "configuration",
        "area",
        "status",
        "possession",
        "landArea",
        "totalUnits",
        "availableUnits",
        "rera",
      ]);
    });

    it("adds the plot status to a plot and the villa type to a villa, and to nothing else (ADR-160)", () => {
      const keys = (overrides: Partial<ProjectData>) =>
        specItems(project(overrides)).map((item) => item.key);
      const plot = { propertyType: "plot", plotStatus: "investment" } as const;
      expect(keys(plot)).toEqual(expect.arrayContaining(["propertyType", "plotStatus"]));
      expect(specItems(project(plot))).toContainEqual({ key: "plotStatus", value: "investment" });
      const villa = { propertyType: "villa", villaType: "row_house" } as const;
      expect(specItems(project(villa))).toContainEqual({ key: "villaType", value: "row_house" });
      expect(keys({ ...plot, propertyType: "apartment" })).not.toContain("plotStatus");
      expect(keys({ ...villa, propertyType: "plot" })).not.toContain("villaType");
      expect(keys({ propertyType: "plot", plotStatus: null })).not.toContain("plotStatus");
    });

    it("carries each fact's value", () => {
      const items = specItems(project({ areaMinSqft: 500, areaMaxSqft: 900 }));
      expect(items[0]).toEqual({ key: "price", rupees: 7_800_000, type: "basic" });
      expect(items[1]).toEqual({ key: "propertyType", value: "apartment" });
      expect(items[2]).toEqual({ key: "configuration", sizes: [2, 3] });
      expect(items[3]).toEqual({ key: "area", min: 500, max: 900 });
      expect(items[4]).toEqual({ key: "status", value: "under_construction" });
      expect(items[5]).toEqual({ key: "possession", date: "2028-12-31" });
      expect(items[6]).toEqual({ key: "landArea", acres: 4.2 });
      expect(items[7]).toEqual({ key: "totalUnits", value: 320 });
      expect(items[8]).toEqual({ key: "availableUnits", value: 184 });
      expect(items[9]).toEqual({ key: "rera", number: "TN/SAMPLE/0000" });
    });

    it("leaves out what the developer did not give, never drawing a blank or a zero", () => {
      const sparse = project({
        price: null,
        priceType: null,
        propertyType: null,
        bhkOptions: [],
        status: null,
        possessionDate: null,
        landAreaAcres: 0,
        totalUnits: null,
        unitCount: 0,
        availableCount: 0,
        reraStatus: "not_applicable",
        reraNumber: null,
      });
      expect(specItems(sparse)).toEqual([]);
    });

    it("leaves out a possession date that is not a real day", () => {
      expect(
        specItems(project({ possessionDate: "2028-13-45" })).map((item) => item.key),
      ).not.toContain("possession");
      expect(specItems(project({ possessionDate: "soon" })).map((item) => item.key)).not.toContain(
        "possession",
      );
    });

    it("counts available units only when units are listed, and then even when none is available", () => {
      expect(
        specItems(project({ unitCount: 0, availableCount: 0 })).map((item) => item.key),
      ).not.toContain("availableUnits");
      const none = specItems(project({ unitCount: 12, availableCount: 0 })).find(
        (item) => item.key === "availableUnits",
      );
      expect(none).toEqual({ key: "availableUnits", value: 0 });
    });

    it("draws a RERA number only for a project under RERA that has one", () => {
      const keys = (overrides: Partial<ProjectData>) =>
        specItems(project(overrides)).map((item) => item.key);
      expect(keys({ reraStatus: "not_applicable", reraNumber: null })).not.toContain("rera");
      expect(keys({ reraStatus: "registered", reraNumber: null })).not.toContain("rera");
      expect(keys({ reraStatus: "registered", reraNumber: "   " })).not.toContain("rera");
    });
  });

  describe("reraReason", () => {
    it("gives the trimmed reason only for a project that is not under RERA", () => {
      expect(
        reraReason({ reraStatus: "not_applicable", reraNotApplicableReason: "  Small layout " }),
      ).toBe("Small layout");
      expect(
        reraReason({ reraStatus: "registered", reraNotApplicableReason: "Small layout" }),
      ).toBeNull();
    });
    it("gives nothing when the reason is missing or blank", () => {
      expect(
        reraReason({ reraStatus: "not_applicable", reraNotApplicableReason: null }),
      ).toBeNull();
      expect(
        reraReason({ reraStatus: "not_applicable", reraNotApplicableReason: "   " }),
      ).toBeNull();
    });
  });

  describe("reraTag", () => {
    it("is nothing for a project that is not under RERA", () => {
      expect(reraTag({ reraStatus: "not_applicable", reraNumber: null })).toBeNull();
    });
    it("carries the number when there is one", () => {
      expect(reraTag({ reraStatus: "registered", reraNumber: " TN/1 " })).toEqual({
        number: "TN/1",
        applied: false,
      });
    });
    it("is the bare tag when under RERA with no number", () => {
      expect(reraTag({ reraStatus: "registered", reraNumber: null })).toEqual({
        number: null,
        applied: false,
      });
      expect(reraTag({ reraStatus: "registered", reraNumber: "" })).toEqual({
        number: null,
        applied: false,
      });
    });
    it("says applied while the number is awaited, and gives no reason", () => {
      expect(reraTag({ reraStatus: "applied", reraNumber: null })).toEqual({
        number: null,
        applied: true,
      });
      expect(reraReason({ reraStatus: "applied", reraNotApplicableReason: "x" })).toBeNull();
    });
  });

  describe("orderUnits", () => {
    it("orders by floor, then by unit number read with its numbers as numbers", () => {
      const ordered = orderUnits([
        unit("A-10", 1),
        unit("B-301", 3),
        unit("A-2", 1),
        unit("A-201", 2),
      ]);
      expect(ordered.map((entry) => entry.number)).toEqual(["A-2", "A-10", "A-201", "B-301"]);
    });
    it("puts units with no floor last", () => {
      const ordered = orderUnits([unit("Z-1", null), unit("A-1", 5), unit("A-0", -1)]);
      expect(ordered.map((entry) => entry.number)).toEqual(["A-0", "A-1", "Z-1"]);
    });
    it("does not change the list it is given", () => {
      const given = [unit("B", 2), unit("A", 1)];
      orderUnits(given);
      expect(given.map((entry) => entry.number)).toEqual(["B", "A"]);
    });
  });

  describe("unitsSummary", () => {
    it("says how many rows are drawn of how many units", () => {
      expect(unitsSummary({ units: [unit("A", 1), unit("B", 1)], unitCount: 320 })).toEqual({
        shown: 2,
        total: 320,
      });
    });
    it("never claims fewer units than rows", () => {
      expect(unitsSummary({ units: [unit("A", 1), unit("B", 1)], unitCount: 1 })).toEqual({
        shown: 2,
        total: 2,
      });
    });
    it("is nothing when there are no units", () => {
      expect(unitsSummary({ units: [], unitCount: 0 })).toBeNull();
    });
  });

  describe("trendSeries", () => {
    const point = (month: string, pricePerSqft: number): TrendPoint => ({ month, pricePerSqft });
    it("orders the months oldest first", () => {
      const series = trendSeries([
        point("2026-10-01", 3),
        point("2026-08-01", 1),
        point("2026-09-01", 2),
      ]);
      expect(series.map((entry) => entry.pricePerSqft)).toEqual([1, 2, 3]);
    });
    it("keeps each month once, the later entry winning", () => {
      const series = trendSeries([point("2026-08-01", 1), point("2026-08-01", 9)]);
      expect(series).toEqual([point("2026-08-01", 9)]);
    });
    it("is empty for no months", () => {
      expect(trendSeries([])).toEqual([]);
    });
  });

  describe("videoLinks", () => {
    it("keeps https links, each once", () => {
      expect(videoLinks(["https://youtu.be/abc", "https://youtu.be/abc"])).toEqual([
        "https://youtu.be/abc",
      ]);
    });
    it("drops anything a page should not open", () => {
      expect(
        videoLinks([
          "http://example.com/v",
          "javascript:alert(1)",
          "data:text/html,hi",
          "https://user:pass@example.com/v",
          "https://user@example.com/v",
          "not a link",
          "",
          "ftp://example.com/v",
        ]),
      ).toEqual([]);
    });
    it("trims the text and shows at most five", () => {
      const many = Array.from({ length: 8 }, (_, index) => ` https://example.com/v${index} `);
      const links = videoLinks(many);
      expect(links).toHaveLength(5);
      expect(links[0]).toBe("https://example.com/v0");
    });
  });
});

describe("UT-project-view: contact, specifications and the trend scale", () => {
  describe("contactLinks", () => {
    it("offers Call and WhatsApp for a number with its plus", () => {
      expect(contactLinks("+914412345678")).toEqual({
        call: "tel:+914412345678",
        whatsapp: "https://wa.me/914412345678",
      });
    });
    it("offers Call alone for a number with no country code", () => {
      expect(contactLinks("4412345678")).toEqual({ call: "tel:4412345678", whatsapp: null });
    });
    it("offers nothing for no number or one that does not fit", () => {
      for (const phone of [
        null,
        "",
        "12345",
        "+1234567890123456",
        "98 400 12345",
        "javascript:1",
      ]) {
        expect(contactLinks(phone)).toEqual({ call: null, whatsapp: null });
      }
    });
  });

  describe("specificationRows", () => {
    it("reads lines of Name: value as pairs", () => {
      expect(
        specificationRows(
          "Structure: RCC framed structure\nFlooring: Vitrified tiles: living areas",
        ),
      ).toEqual({
        kind: "pairs",
        rows: [
          { name: "Structure", value: "RCC framed structure" },
          { name: "Flooring", value: "Vitrified tiles: living areas" },
        ],
      });
    });
    it("reads anything else as paragraphs, so nothing typed is lost", () => {
      expect(
        specificationRows("Structure: RCC\nGranite counters in the kitchen\n\nTeak doors"),
      ).toEqual({
        kind: "text",
        paragraphs: ["Structure: RCC\nGranite counters in the kitchen", "Teak doors"],
      });
    });
    it("is nothing for no text", () => {
      expect(specificationRows(null)).toBeNull();
      expect(specificationRows("  \n \n")).toBeNull();
    });
    it("does not read a line with no value, or a very long name, as a pair", () => {
      expect(specificationRows("Structure:")?.kind).toBe("text");
      expect(specificationRows(`${"x".repeat(41)}: value`)?.kind).toBe("text");
    });
  });

  describe("trendScale", () => {
    const series = (...values: number[]): TrendPoint[] =>
      values.map((pricePerSqft, index) => ({
        month: `2026-${String(index + 1).padStart(2, "0")}-01`,
        pricePerSqft,
      }));

    it("is nothing for fewer than two months", () => {
      expect(trendScale([])).toBeNull();
      expect(trendScale(series(8000))).toBeNull();
    });
    it("runs in round steps from below the lowest to above the highest", () => {
      const scale = trendScale(series(7650, 7720, 7810, 7900, 8020, 8110, 8230, 8350));
      expect(scale).not.toBeNull();
      if (!scale) return;
      expect(scale.min).toBeLessThanOrEqual(7650);
      expect(scale.max).toBeGreaterThanOrEqual(8350);
      expect(scale.ticks[0]).toBe(scale.min);
      expect(scale.ticks.at(-1)).toBe(scale.max);
      expect(scale.ticks.length).toBeGreaterThanOrEqual(3);
      expect(scale.ticks.length).toBeLessThanOrEqual(6);
    });
    it("gives months that are all the same value room either side", () => {
      const scale = trendScale(series(8000, 8000, 8000));
      expect(scale).not.toBeNull();
      if (!scale) return;
      expect(scale.min).toBeLessThan(8000);
      expect(scale.max).toBeGreaterThan(8000);
    });
    it("never goes below zero", () => {
      const scale = trendScale(series(1, 2));
      expect(scale?.min).toBeGreaterThanOrEqual(0);
    });
    it("places a value on the scale from 0 to 1", () => {
      const scale = { min: 7500, max: 8500, ticks: [7500, 8000, 8500] };
      expect(trendFraction(7500, scale)).toBe(0);
      expect(trendFraction(8000, scale)).toBe(0.5);
      expect(trendFraction(8500, scale)).toBe(1);
    });
  });

  describe("trendLabelIndexes", () => {
    it("names every month when there are four or fewer", () => {
      expect(trendLabelIndexes(2)).toEqual([0, 1]);
      expect(trendLabelIndexes(4)).toEqual([0, 1, 2, 3]);
    });
    it("names the first, the last and two between when there are more", () => {
      expect(trendLabelIndexes(12)).toEqual([0, 4, 7, 11]);
      expect(trendLabelIndexes(8)).toEqual([0, 2, 5, 7]);
    });
  });
});

describe("UT-project-view: monogram and unit status", () => {
  it("makes the monogram from the first two words of the developer's name", () => {
    expect(developerInitials("Kadal Homes")).toBe("KH");
    expect(developerInitials("  nila   habitats  private limited")).toBe("NH");
    expect(developerInitials("Olive")).toBe("O");
    expect(developerInitials("")).toBe("");
  });
  it("names every unit status the way the status badge does", () => {
    expect(UNIT_BADGE_STATUS).toEqual({
      available: "available",
      hold: "onHold",
      sold: "sold",
      blocked: "blocked",
    });
  });
});

describe("UT-project-view: the page description", () => {
  const base = { seoDescription: null, description: null };
  it("prefers the developer's own SEO description, on one line", () => {
    expect(
      projectMetaDescription({
        ...base,
        seoDescription: "  Gated  homes\n on the OMR. ",
        description: "Other",
      }),
    ).toBe("Gated homes on the OMR.");
  });
  it("otherwise takes the first paragraph of the description", () => {
    expect(
      projectMetaDescription({ ...base, description: "A gated community.\n\nSecond paragraph." }),
    ).toBe("A gated community.");
  });
  it("cuts a long first paragraph at a word and adds an ellipsis", () => {
    const long = "word ".repeat(80).trim();
    const text = projectMetaDescription({ ...base, description: long });
    expect(text?.endsWith("…")).toBe(true);
    expect((text ?? "").length).toBeLessThanOrEqual(161);
  });
  it("is nothing when there is neither", () => {
    expect(projectMetaDescription(base)).toBeNull();
    expect(projectMetaDescription({ ...base, seoDescription: "   " })).toBeNull();
  });
});
