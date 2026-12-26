// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { changeField } from "../../../../tests/select";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

// The navigation's pending state is React's own transition; here it is set by hand, and every change that goes
// through `startTransition` is counted, so the loader can be tested without a real server round trip.
const transition = vi.hoisted(() => ({ pending: false, started: 0 }));
vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    useTransition: () => [
      transition.pending,
      (callback: () => void) => {
        transition.started += 1;
        callback();
      },
    ],
  };
});

const {
  ProjectsNoMatch,
  ProjectsRail,
  ProjectsToolbar,
  appliedChips,
  filtersOf,
  valuesOf,
  without,
} = await import("../project-filter-controls.client");
const { ProjectsListFrame, ProjectsNavigationProvider } =
  await import("../projects-navigation.client");
const { parseProjectFilters, PROJECT_SEARCH_ADDRESS_NAME } = await import("../filter-schemas");

const words = en.domain.filters;
const own = en.domain.projectFilters;
const list = en.projects.list;
const choices = {
  builders: [
    { id: "kadal", name: "Kadal Homes", count: 4 },
    { id: "olive", name: "Olive Builders", count: 3 },
  ],
};
const RADIUS = "r";
const nothing = parseProjectFilters({});
const filled = parseProjectFilters({
  [PROJECT_SEARCH_ADDRESS_NAME]: "Kadal",
  locality: "Porur",
  lat: "13.0382",
  lng: "80.1565",
  [RADIUS]: "10",
  builders: "kadal,olive",
  type: "villa",
  bhk: "3",
  max: "15000000",
  status: "ready_to_move",
  sort: "price_asc",
});

/** A stand-in for the resale page's place box (its own tests cover the route): one button picks Adyar with its point. */
function FakePlaceBox({
  id,
  values,
  onChange,
  applyWhileTyping = false,
}: {
  id: string;
  values: ReturnType<typeof valuesOf>;
  onChange: (next: ReturnType<typeof valuesOf>) => void;
  applyWhileTyping?: boolean;
}) {
  return (
    <button
      id={id}
      type="button"
      data-live={applyWhileTyping}
      onClick={() =>
        onChange({ ...values, locality: "Adyar", point: { lat: 13.0012, lng: 80.2565 } })
      }
    >
      Pick Adyar
    </button>
  );
}

function renderPage(ui: ReactElement, filters = nothing) {
  return renderWithMessages(
    <ProjectsNavigationProvider filters={filters} placeBox={FakePlaceBox}>
      {ui}
    </ProjectsNavigationProvider>,
  );
}

beforeEach(() => {
  router.push.mockClear();
  router.replace.mockClear();
  transition.pending = false;
  transition.started = 0;
});

describe("the address and the panel's values", () => {
  it("turns the address into panel values and back, keeping the sort", () => {
    expect(valuesOf(nothing)).toEqual({
      keyword: "",
      locality: null,
      point: null,
      radiusKm: null,
      builders: [],
      type: null,
      bhk: null,
      max: null,
      status: null,
    });
    expect(filtersOf(valuesOf(filled), "price_asc")).toEqual(filled);
    expect(filtersOf(valuesOf(nothing), "newest")).toEqual({ sort: "newest" });
  });

  it("leaves out a point and a distance that have no place to belong to", () => {
    const values = { ...valuesOf(filled), locality: null };
    expect(filtersOf(values, "featured")).not.toHaveProperty("point");
    expect(filtersOf(values, "featured")).not.toHaveProperty("radiusKm");
  });

  it("drops a chip's filter and nothing else", () => {
    const withoutBhk = without(filled, "bhk");
    expect(withoutBhk.bhk).toBeUndefined();
    expect(withoutBhk).toMatchObject({ keyword: "Kadal", locality: "Porur", type: "villa" });
  });

  it("takes the point and the distance off with the place", () => {
    const next = without(filled, "locality");
    expect(next.locality).toBeUndefined();
    expect(next.point).toBeUndefined();
    expect(next.radiusKm).toBeUndefined();
  });

  it("takes off one builder, then the list when the last one goes", () => {
    expect(without(filled, "builder:kadal").builders).toEqual(["olive"]);
    expect(without(without(filled, "builder:kadal"), "builder:olive").builders).toBeUndefined();
  });

  it("words each applied filter for its chip, in the panel's order, with a chip for each builder", () => {
    const translate = ((key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key) as never;
    const chips = appliedChips(filled, translate, "en", choices.builders);
    expect(chips.map((chip) => chip.id)).toEqual([
      "keyword",
      "locality",
      "builder:kadal",
      "builder:olive",
      "type",
      "bhk",
      "max",
      "status",
    ]);
    expect(
      chips.filter((chip) => chip.id.startsWith("builder:")).map((chip) => chip.label),
    ).toEqual(["Kadal Homes", "Olive Builders"]);
    expect(appliedChips(nothing, translate, "en")).toEqual([]);
  });
});

describe("ProjectsRail: changes the address, never keeps filters of its own", () => {
  it("replaces the address with the chosen filter, keeping the scroll", async () => {
    renderPage(<ProjectsRail choices={choices} />);
    await userEvent.click(screen.getByRole("button", { name: "2 BHK" }));
    expect(router.replace).toHaveBeenCalledWith("/projects?bhk=2", { scroll: false });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("draws the place box the page gave, applying a pick at once with its point", async () => {
    renderPage(<ProjectsRail choices={choices} />);
    const box = screen.getByText("Pick Adyar");
    expect(box).toHaveAttribute("data-live", "false");
    await userEvent.click(box);
    expect(router.replace).toHaveBeenCalledWith(
      "/projects?locality=Adyar&lat=13.0012&lng=80.2565",
      {
        scroll: false,
      },
    );
  });

  it("keeps the other filters and the sort in the new address, in the fixed order", async () => {
    renderPage(<ProjectsRail choices={choices} />, filled);
    await userEvent.click(screen.getByText("Pick Adyar"));
    expect(router.replace).toHaveBeenCalledWith(
      "/projects?q=Kadal&locality=Adyar&lat=13.0012&lng=80.2565&r=10&builders=kadal%2Colive&type=villa&bhk=3&max=15000000&status=ready_to_move&sort=price_asc",
      { scroll: false },
    );
  });

  it("writes the builders chosen by id, adding to the ones already in the address", async () => {
    renderPage(<ProjectsRail choices={choices} />, parseProjectFilters({ builders: "olive" }));
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${own.builders}: `) }));
    await userEvent.click(await screen.findByRole("option", { name: /Kadal Homes/ }));
    expect(router.replace).toHaveBeenLastCalledWith("/projects?builders=olive%2Ckadal", {
      scroll: false,
    });
  });

  it("clears every filter and keeps the sort", async () => {
    renderPage(<ProjectsRail choices={choices} />, filled);
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenCalledWith("/projects?sort=price_asc", { scroll: false });
  });

  it("goes to the plain address when nothing is left", async () => {
    renderPage(<ProjectsRail choices={choices} />);
    await userEvent.click(screen.getByRole("button", { name: "1 BHK" }));
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenLastCalledWith("/projects", { scroll: false });
  });
});

describe("ProjectsToolbar: count, sort, chips and the phone sheet", () => {
  it("says how many projects are shown, in the singular too", () => {
    const { unmount } = renderPage(<ProjectsToolbar choices={choices} count={12} />);
    expect(screen.getByRole("status")).toHaveTextContent("12 projects");
    unmount();
    renderPage(<ProjectsToolbar choices={choices} count={1} />);
    expect(screen.getByRole("status")).toHaveTextContent("1 project");
  });

  it("draws no chips and no budget note when nothing is set", () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />);
    expect(screen.queryByRole("group", { name: en.domain.results.active.label })).toBeNull();
    expect(screen.queryByText(list.budgetNote)).toBeNull();
  });

  it("draws a removable chip for each filter, one for each builder, and removes just that one", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />, filled);
    const group = screen.getByRole("group", { name: en.domain.results.active.label });
    expect(within(group).getAllByRole("button", { name: /^Remove filter: / })).toHaveLength(8);
    await userEvent.click(
      within(group).getByRole("button", { name: "Remove filter: Kadal Homes" }),
    );
    expect(router.replace).toHaveBeenCalledWith(
      "/projects?q=Kadal&locality=Porur&lat=13.0382&lng=80.1565&r=10&builders=olive&type=villa&bhk=3&max=15000000&status=ready_to_move&sort=price_asc",
      { scroll: false },
    );
  });

  it("takes the place off with its point and distance", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />, filled);
    const group = screen.getByRole("group", { name: en.domain.results.active.label });
    await userEvent.click(within(group).getByRole("button", { name: "Remove filter: Porur" }));
    expect(router.replace).toHaveBeenCalledWith(
      "/projects?q=Kadal&builders=kadal%2Colive&type=villa&bhk=3&max=15000000&status=ready_to_move&sort=price_asc",
      { scroll: false },
    );
  });

  it("clears all from the chips", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />, filled);
    const group = screen.getByRole("group", { name: en.domain.results.active.label });
    await userEvent.click(within(group).getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenCalledWith("/projects?sort=price_asc", { scroll: false });
  });

  it("says that rent, unpriced and per sq ft projects are treated differently once a budget is set", () => {
    renderPage(
      <ProjectsToolbar choices={choices} count={2} />,
      parseProjectFilters({ max: "7500000" }),
    );
    expect(screen.getByText(list.budgetNote)).toBeInTheDocument();
  });

  it("changes the sort, and writes the default sort as no sort", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />);
    const sort = screen.getByRole("combobox", { name: words.sortLabel });
    await changeField(sort, words.sort.priceDesc);
    expect(router.replace).toHaveBeenLastCalledWith("/projects?sort=price_desc", {
      scroll: false,
    });
  });

  it("offers Featured, Newest and the two price orders", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />);
    const sort = screen.getByRole("combobox", { name: words.sortLabel });
    await userEvent.click(sort);
    const options = (await screen.findAllByRole("option")).map((option) => option.textContent);
    expect(options).toEqual([
      en.domain.projectFilters.sortFeatured,
      words.sort.newest,
      words.sort.priceAsc,
      words.sort.priceDesc,
    ]);
  });

  it("applies the phone sheet with one push, so Back returns to the list as it was", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />);
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(within(dialog).getByRole("button", { name: "2 BHK" }));
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.domain.projectFilters.show }),
    );
    expect(router.push).toHaveBeenCalledWith("/projects?bhk=2");
  });

  it("gives the sheet a place box that counts the typed text as part of its draft", async () => {
    renderPage(<ProjectsToolbar choices={choices} count={3} />);
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    const box = within(dialog).getByText("Pick Adyar");
    expect(box).toHaveAttribute("data-live", "true");
    await userEvent.click(box);
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.domain.projectFilters.show }),
    );
    expect(router.push).toHaveBeenCalledWith("/projects?locality=Adyar&lat=13.0012&lng=80.2565");
  });
});

describe("ProjectsNoMatch", () => {
  it("says no project matches, offers the way out and is not the coming-soon state", async () => {
    renderPage(<ProjectsNoMatch />, filled);
    expect(screen.getByRole("heading", { name: list.noMatch.title })).toBeInTheDocument();
    expect(screen.getByText(list.noMatch.body)).toBeInTheDocument();
    expect(screen.queryByText(list.empty.title)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenCalledWith("/projects?sort=price_asc", { scroll: false });
  });
});

describe("the loader: rail, bar and list share one pending state", () => {
  function Page() {
    return (
      <>
        <ProjectsRail choices={choices} />
        <ProjectsToolbar choices={choices} count={3} />
        <ProjectsListFrame>
          <p>The cards</p>
        </ProjectsListFrame>
      </>
    );
  }

  it("shows the cards while nothing is on its way", () => {
    renderPage(<Page />);
    expect(screen.getByText("The cards")).toBeInTheDocument();
    expect(document.querySelector('[data-slot="projects-loading"]')).toBeNull();
  });

  it("shows loading cards instead of the list, and marks the bar busy, while a change is on its way", () => {
    transition.pending = true;
    renderPage(<Page />);
    expect(screen.queryByText("The cards")).toBeNull();
    const loading = document.querySelector('[data-slot="projects-loading"]');
    expect(loading).toHaveAttribute("aria-busy", "true");
    expect(within(loading as HTMLElement).getByRole("status")).toHaveTextContent(list.loadingTitle);
    expect(
      document.querySelectorAll(
        '[data-slot="projects-loading"] [data-slot="card"], [data-slot="projects-loading"] > div > *',
      ).length,
    ).toBeGreaterThan(0);
    expect(document.querySelector('[data-slot="project-filter-bar"]')).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });

  it("starts the transition for a rail change, a chip, the sort, Clear all and the sheet's Show", async () => {
    renderPage(<Page />, filled);
    await userEvent.click(screen.getAllByRole("button", { name: "2 BHK" }).at(0) as HTMLElement);
    expect(transition.started).toBe(1);
    const group = screen.getByRole("group", { name: en.domain.results.active.label });
    await userEvent.click(within(group).getByRole("button", { name: "Remove filter: 3 BHK" }));
    expect(transition.started).toBe(2);
    await changeField(screen.getByRole("combobox", { name: words.sortLabel }), words.sort.newest);
    expect(transition.started).toBe(3);
    await userEvent.click(within(group).getByRole("button", { name: words.clearAll }));
    expect(transition.started).toBe(4);
    await userEvent.click(screen.getByRole("button", { name: /^Filters/ }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.domain.projectFilters.show }),
    );
    expect(transition.started).toBe(5);
  });

  it("passes the cards on when there is no provider (the Design Lab)", () => {
    renderWithMessages(
      <ProjectsListFrame>
        <p>Sample cards</p>
      </ProjectsListFrame>,
    );
    expect(screen.getByText("Sample cards")).toBeInTheDocument();
  });
});
