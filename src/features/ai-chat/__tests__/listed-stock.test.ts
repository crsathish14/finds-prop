import { describe, expect, it } from "vitest";
import { CITY_ZONES } from "@/config/zones";
import {
  asksForListings,
  createListedStock,
  kindsNamed,
  LISTED_ENTRIES_MAX,
  listedText,
  namesOnlyListed,
  NOTHING_LISTED,
  placesNamed,
} from "../listed-stock";

// UT-ai-listed-stock (ADR-175 amendment, 13 Dec 2026): what this message's searches found listed, collected by code from
// the search results, and the fact check that keeps a reply button from naming a place or a kind with nothing behind
// it. Every home, place and count here is made up.

const home = (propertyType: string | null, locality: string | null, city = "Chennai") => ({
  propertyType,
  untrustedText: { title: "A home", locality, city },
});
const project = (locality: string) => ({ untrustedText: { name: "A project", locality } });

/** A home search result with the fields the collector reads; the rest of the shape is left out on purpose. */
function homesResult(fields: Record<string, unknown> = {}) {
  return {
    total: 0,
    homes: [],
    projects: [],
    widened: null,
    alternative: null,
    priceRange: null,
    narrowBy: null,
    slightlyAboveBudget: null,
    ...fields,
  };
}

const askPlots = { propertyTypes: ["plot"], locality: "Nungambakkam", city: null };

describe("UT-ai-listed-stock: what the searches found listed", () => {
  it("is nothing searched until a home or project search gives a result", () => {
    const listed = createListedStock();
    listed.add("calculate_emi", {}, { emi: 1 });
    expect(listed.stock()).toEqual(NOTHING_LISTED);
    expect(listedText(listed.stock())).toBeNull();
  });

  it("keeps a search that found nothing as searched, with nothing listed", () => {
    const listed = createListedStock("Chennai");
    listed.add("search_properties", askPlots, homesResult());
    const stock = listed.stock();
    expect(stock.searched).toBe(true);
    expect(stock.entries).toEqual([]);
    expect(stock.searches).toEqual([
      { what: "homes", area: "Nungambakkam", city: "Chennai", kinds: ["plot"], total: 0 },
    ]);
    expect(listedText(stock)).toBe(
      "Searched homes: plot in Nungambakkam, Chennai: 0 matched.\nListed: nothing.",
    );
  });

  it("lists the cards by their own kind and area, the projects by the kinds asked, and the area's total", () => {
    const listed = createListedStock();
    listed.add(
      "search_properties",
      { propertyTypes: ["plot"], locality: "Guduvanchery", city: "Chengalpattu" },
      homesResult({
        total: 3,
        homes: [home("plot", "Guduvanchery", "Chengalpattu")],
        projects: [project("Guduvanchery"), project("Guduvanchery")],
      }),
    );
    expect(listed.stock().entries).toEqual([
      { area: "Guduvanchery", city: "Chengalpattu", kinds: ["plot"], count: 3 },
    ]);
  });

  it("takes a widened search's homes from their cards, never as stock of the area asked", () => {
    const listed = createListedStock("Chennai");
    listed.add(
      "search_properties",
      askPlots,
      homesResult({ total: 1, widened: { radiusKm: 15 }, homes: [home("plot", "Tambaram")] }),
    );
    expect(listed.stock().entries).toEqual([
      { area: "Tambaram", city: "Chennai", kinds: ["plot"], count: 1 },
    ]);
  });

  it("reads the price range, the nearest bedroom count, the split and the home slightly above the budget", () => {
    const listed = createListedStock("Chennai");
    listed.add(
      "search_properties",
      { propertyTypes: ["apartment"], locality: "Porur", city: null },
      homesResult({
        priceRange: { lowestText: "₹40 L", highestText: "₹90 L", homesThere: 6 },
        alternative: { bhk: 3, total: 2, homes: [home("apartment", "Porur")] },
        slightlyAboveBudget: home("apartment", "Porur"),
      }),
    );
    listed.add(
      "search_properties",
      { propertyTypes: null, locality: null, city: null },
      homesResult({
        total: 40,
        narrowBy: {
          areas: [{ count: 12, untrustedText: { name: "Velachery" } }],
          bedrooms: [{ bhk: 2, count: 20 }],
          statuses: [],
        },
      }),
    );
    const stock = listed.stock();
    expect(stock.entries).toContainEqual({
      area: "Porur",
      city: "Chennai",
      kinds: ["apartment"],
      count: 6,
    });
    expect(stock.entries).toContainEqual({
      area: "Velachery",
      city: "Chennai",
      kinds: [],
      count: 12,
    });
    expect(stock.bedrooms).toEqual([
      { bhk: 2, count: 20 },
      { bhk: 3, count: 2 },
    ]);
  });

  it("reads a project search and the localities list, and keeps at most fifteen entries", () => {
    const listed = createListedStock();
    listed.add(
      "search_projects",
      { propertyTypes: ["villa"], locality: null, city: "Chennai" },
      { total: 1, projects: [project("Guduvanchery")], slightlyAboveBudget: null, narrowBy: null },
    );
    listed.add("list_localities", null, {
      localities: Array.from({ length: 20 }, (_, index) => ({
        homes: index + 1,
        projects: 0,
        untrustedText: { name: `Area ${index}` },
      })),
    });
    const stock = listed.stock();
    expect(stock.searches[0]).toMatchObject({ what: "projects", kinds: ["villa"] });
    expect(stock.entries).toHaveLength(LISTED_ENTRIES_MAX);
    expect(stock.entries[0]).toEqual({ area: "Area 19", city: null, kinds: [], count: 20 });
  });

  it("skips a result that does not fit, and cleans third-party names", () => {
    const listed = createListedStock();
    listed.add("search_properties", askPlots, { nothing: true });
    expect(listed.stock().searched).toBe(false);
    listed.add(
      "search_properties",
      askPlots,
      homesResult({ total: 1, homes: [home("plot", "  Tambaram ​ ")] }),
    );
    expect(listed.stock().entries).toContainEqual({
      area: "Tambaram",
      city: "Chennai",
      kinds: ["plot"],
      count: 1,
    });
  });
});

describe("UT-ai-listed-stock: a search that found nothing (ADR-216 amendment, step 2)", () => {
  const nothingInNungambakkam = (fields: Record<string, unknown> = {}) => {
    const listed = createListedStock("Chennai");
    listed.add(
      "search_properties",
      askPlots,
      homesResult({
        nearbyAreas: [
          {
            count: 3,
            distanceKm: 4,
            propertyTypes: ["plot"],
            untrustedText: { name: "Ashok Nagar" },
          },
          {
            count: 2,
            distanceKm: 7.8,
            propertyTypes: ["plot"],
            untrustedText: { name: "Valasaravakkam" },
          },
        ],
        otherKinds: [
          { propertyType: "apartment", count: 2 },
          { propertyType: "commercial", count: 1 },
        ],
        ...fields,
      }),
    );
    return listed.stock();
  };

  it("lists each nearby area with its kinds and count, and the other kinds in the area asked", () => {
    expect(nothingInNungambakkam().entries).toEqual([
      { area: "Ashok Nagar", city: "Chennai", kinds: ["plot"], count: 3 },
      { area: "Valasaravakkam", city: "Chennai", kinds: ["plot"], count: 2 },
      { area: "Nungambakkam", city: "Chennai", kinds: ["apartment"], count: 2 },
      { area: "Nungambakkam", city: "Chennai", kinds: ["commercial"], count: 1 },
    ]);
  });

  it("keeps the other kinds in the area asked when its search was widened", () => {
    expect(nothingInNungambakkam({ widened: { radiusKm: 5 } }).entries).toContainEqual({
      area: "Nungambakkam",
      city: "Chennai",
      kinds: ["apartment"],
      count: 2,
    });
  });

  it("lets the buttons offer them, and still drops an area or kind it does not give", () => {
    const fits = (text: string) => namesOnlyListed(text, nothingInNungambakkam(), CITY_ZONES);
    expect(fits("Show plots in Ashok Nagar")).toBe(true);
    expect(fits("Plots in Valasaravakkam under ___")).toBe(true);
    expect(fits("Flats in Nungambakkam")).toBe(true);
    expect(fits("Any offices in Nungambakkam?")).toBe(true);
    expect(fits("Plots in Nungambakkam")).toBe(false);
    expect(fits("Villas in Nungambakkam")).toBe(false);
    expect(fits("Plots in Adyar")).toBe(false);
    expect(fits("Flats in Ashok Nagar")).toBe(false);
  });

  it("skips nearby areas and other kinds that do not fit, never throwing", () => {
    const listed = createListedStock("Chennai");
    listed.add(
      "search_properties",
      askPlots,
      homesResult({
        nearbyAreas: "not a list",
        otherKinds: [{ propertyType: "castle", count: 1 }],
      }),
    );
    expect(listed.stock().entries).toEqual([]);
  });
});

describe("UT-ai-listed-stock: a general question is not a search (step 2)", () => {
  it("tells a general question about a kind from a button that asks for listings", () => {
    expect(asksForListings("What should I check before buying a plot?")).toBe(false);
    expect(asksForListings("How do I check a plot's approval")).toBe(false);
    expect(asksForListings("Is a plot or a flat easier to resell?")).toBe(false);
    expect(asksForListings("Explain DTCP approval for plots")).toBe(false);
    expect(asksForListings("Show me plots")).toBe(true);
    expect(asksForListings("Any plots under 40 lakh?")).toBe(true);
    expect(asksForListings("Are there plots for sale?")).toBe(true);
    expect(asksForListings("Do you have villas?")).toBe(true);
    expect(asksForListings("Plots under ___")).toBe(true);
    expect(asksForListings("Villas instead")).toBe(true);
    expect(asksForListings("Can I see 2 BHK flats?")).toBe(true);
  });

  it("keeps a general question about a kind found none of, and still drops a search for it", () => {
    const listed = createListedStock("Chennai");
    listed.add("search_properties", askPlots, homesResult());
    const fits = (text: string) => namesOnlyListed(text, listed.stock(), CITY_ZONES);
    expect(fits("What should I check before buying a plot?")).toBe(true);
    expect(fits("How is a plot's guideline value worked out?")).toBe(true);
    expect(fits("Show me plots")).toBe(false);
    expect(fits("Any plots under ___ lakh?")).toBe(false);
    expect(fits("Plots in Adyar?")).toBe(false);
    // A question that names a place is still checked against what is listed there.
    expect(fits("What should I check before buying a plot in Adyar?")).toBe(false);
  });
});

describe("UT-ai-listed-stock: the fact check of a reply button", () => {
  const plotsSearch = () => {
    const listed = createListedStock("Chennai");
    listed.add("search_properties", askPlots, homesResult());
    listed.add(
      "search_properties",
      { propertyTypes: ["plot"], locality: null, city: null },
      homesResult({
        total: 2,
        homes: [home("plot", "Tambaram"), home("plot", "Guduvanchery", "Chengalpattu")],
      }),
    );
    listed.add(
      "search_properties",
      { propertyTypes: ["apartment"], locality: "Anna Nagar East", city: null },
      homesResult({ total: 1, homes: [home("apartment", "Anna Nagar East")] }),
    );
    return listed.stock();
  };
  const fits = (text: string) => namesOnlyListed(text, plotsSearch(), CITY_ZONES);

  it("finds the kinds by their own and their builders' words", () => {
    expect(kindsNamed("A 2 BHK flat or an apartment")).toEqual(["apartment"]);
    expect(kindsNamed("vacant land, plots")).toEqual(["plot"]);
    expect(kindsNamed("Any co-working office space?")).toEqual(["commercial"]);
    expect(kindsNamed("independent house or a villa")).toEqual(["villa", "house"]);
    expect(kindsNamed("How does EMI work?")).toEqual([]);
  });

  it("finds districts, zones, zone areas and searched places, the longer name winning", () => {
    const stock = plotsSearch();
    expect(placesNamed("flats in Anna Nagar East", stock, CITY_ZONES)).toEqual(["anna nagar east"]);
    expect(placesNamed("Homes in south chennai or Coimbatore?", stock, CITY_ZONES)).toEqual([
      "coimbatore",
      "south chennai",
    ]);
    // A direction alone is not a place.
    expect(placesNamed("A south facing house", stock, CITY_ZONES)).toEqual([]);
  });

  it("keeps a button for an area and kind that are listed, by area, city or zone", () => {
    expect(fits("Show me the plots in Tambaram")).toBe(true);
    expect(fits("Plots in Guduvanchery under ___")).toBe(true);
    expect(fits("Any land in Chengalpattu?")).toBe(true);
    expect(fits("Plots in South Chennai")).toBe(true);
    expect(fits("Flats in Anna Nagar East")).toBe(true);
    expect(fits("Show more plots")).toBe(true);
  });

  it("drops a button for an area or a kind with nothing listed, whatever the case", () => {
    expect(fits("Plots in Adyar?")).toBe(false);
    expect(fits("plots in adyar")).toBe(false);
    expect(fits("Show plots in Nungambakkam under ___")).toBe(false);
    expect(fits("Villas in Tambaram")).toBe(false);
    expect(fits("Any offices?")).toBe(false);
    expect(fits("Flats in Tambaram")).toBe(false);
    expect(fits("Homes in Coimbatore")).toBe(false);
  });

  it("leaves a button that names no place and no kind, and every button when no search ran", () => {
    expect(fits("How much EMI for ___ lakh?")).toBe(true);
    expect(fits("What documents should I check?")).toBe(true);
    expect(namesOnlyListed("Plots in Adyar?", NOTHING_LISTED, CITY_ZONES)).toBe(true);
  });
});
