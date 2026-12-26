// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { changeField } from "../../../../tests/select";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const {
  ProjectsNoMatch,
  ProjectsRail,
  ProjectsToolbar,
  appliedChips,
  filtersOf,
  valuesOf,
  without,
} = await import("../project-filter-controls.client");
const { parseProjectFilters, PROJECT_SEARCH_ADDRESS_NAME } = await import("../filter-schemas");

const words = en.domain.filters;
const list = en.projects.list;
const choices = { areas: ["Adyar", "Porur"], zones: ["South Chennai"] };
const nothing = parseProjectFilters({});
const filled = parseProjectFilters({
  [PROJECT_SEARCH_ADDRESS_NAME]: "Kadal",
  area: "Porur",
  type: "villa",
  bhk: "3",
  max: "15000000",
  status: "ready_to_move",
  sort: "price_asc",
});

beforeEach(() => {
  router.push.mockClear();
  router.replace.mockClear();
});

describe("the address and the panel's values", () => {
  it("turns the address into panel values and back, keeping the sort", () => {
    expect(valuesOf(nothing)).toEqual({
      keyword: "",
      area: null,
      type: null,
      bhk: null,
      max: null,
      status: null,
    });
    expect(filtersOf(valuesOf(filled), "price_asc")).toEqual(filled);
    expect(filtersOf(valuesOf(nothing), "newest")).toEqual({ sort: "newest" });
  });

  it("drops a chip's filter and nothing else", () => {
    const without_bhk = without(filled, "bhk");
    expect(without_bhk.bhk).toBeUndefined();
    expect(without_bhk).toMatchObject({ keyword: "Kadal", area: "Porur", type: "villa" });
  });

  it("words each applied filter for its chip, in the panel's order", () => {
    const translate = ((key: string, values?: Record<string, unknown>) =>
      values ? `${key}:${JSON.stringify(values)}` : key) as never;
    const chips = appliedChips(filled, translate, "en");
    expect(chips.map((chip) => chip.id)).toEqual([
      "keyword",
      "area",
      "type",
      "bhk",
      "max",
      "status",
    ]);
    expect(appliedChips(nothing, translate, "en")).toEqual([]);
  });
});

describe("ProjectsRail: changes the address, never keeps filters of its own", () => {
  it("replaces the address with the chosen filter, keeping the scroll", async () => {
    renderWithMessages(<ProjectsRail filters={nothing} choices={choices} />);
    await userEvent.click(screen.getByRole("button", { name: "2 BHK" }));
    expect(router.replace).toHaveBeenCalledWith("/projects?bhk=2", { scroll: false });
    expect(router.push).not.toHaveBeenCalled();
  });

  it("keeps the other filters and the sort in the new address, in the fixed order", async () => {
    renderWithMessages(<ProjectsRail filters={filled} choices={choices} />);
    await changeField(
      screen.getByRole("combobox", { name: en.domain.searchCard.locality.label }),
      "Adyar",
    );
    expect(router.replace).toHaveBeenCalledWith(
      "/projects?q=Kadal&area=Adyar&type=villa&bhk=3&max=15000000&status=ready_to_move&sort=price_asc",
      { scroll: false },
    );
  });

  it("clears every filter and keeps the sort", async () => {
    renderWithMessages(<ProjectsRail filters={filled} choices={choices} />);
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenCalledWith("/projects?sort=price_asc", { scroll: false });
  });

  it("goes to the plain address when nothing is left", async () => {
    renderWithMessages(<ProjectsRail filters={nothing} choices={choices} />);
    await userEvent.click(screen.getByRole("button", { name: "1 BHK" }));
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenLastCalledWith("/projects", { scroll: false });
  });
});

describe("ProjectsToolbar: count, sort, chips and the phone sheet", () => {
  it("says how many projects are shown, in the singular too", () => {
    const { unmount } = renderWithMessages(
      <ProjectsToolbar filters={nothing} choices={choices} count={12} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("12 projects");
    unmount();
    renderWithMessages(<ProjectsToolbar filters={nothing} choices={choices} count={1} />);
    expect(screen.getByRole("status")).toHaveTextContent("1 project");
  });

  it("draws no chips and no budget note when nothing is set", () => {
    renderWithMessages(<ProjectsToolbar filters={nothing} choices={choices} count={3} />);
    expect(screen.queryByRole("group", { name: en.domain.results.active.label })).toBeNull();
    expect(screen.queryByText(list.budgetNote)).toBeNull();
  });

  it("draws a removable chip for each filter and removes just that one", async () => {
    renderWithMessages(<ProjectsToolbar filters={filled} choices={choices} count={3} />);
    const group = screen.getByRole("group", { name: en.domain.results.active.label });
    expect(within(group).getAllByRole("button", { name: /^Remove filter: / })).toHaveLength(6);
    await userEvent.click(within(group).getByRole("button", { name: "Remove filter: 3 BHK" }));
    expect(router.replace).toHaveBeenCalledWith(
      "/projects?q=Kadal&area=Porur&type=villa&max=15000000&status=ready_to_move&sort=price_asc",
      { scroll: false },
    );
  });

  it("clears all from the chips", async () => {
    renderWithMessages(<ProjectsToolbar filters={filled} choices={choices} count={3} />);
    const group = screen.getByRole("group", { name: en.domain.results.active.label });
    await userEvent.click(within(group).getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenCalledWith("/projects?sort=price_asc", { scroll: false });
  });

  it("says that rent, unpriced and per sq ft projects are treated differently once a budget is set", () => {
    renderWithMessages(
      <ProjectsToolbar
        filters={parseProjectFilters({ max: "7500000" })}
        choices={choices}
        count={2}
      />,
    );
    expect(screen.getByText(list.budgetNote)).toBeInTheDocument();
  });

  it("changes the sort, and writes the default sort as no sort", async () => {
    renderWithMessages(<ProjectsToolbar filters={nothing} choices={choices} count={3} />);
    const sort = screen.getByRole("combobox", { name: words.sortLabel });
    await changeField(sort, words.sort.priceDesc);
    expect(router.replace).toHaveBeenLastCalledWith("/projects?sort=price_desc", {
      scroll: false,
    });
  });

  it("offers Featured, Newest and the two price orders", async () => {
    renderWithMessages(<ProjectsToolbar filters={nothing} choices={choices} count={3} />);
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
    renderWithMessages(<ProjectsToolbar filters={nothing} choices={choices} count={3} />);
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(within(dialog).getByRole("button", { name: "2 BHK" }));
    expect(router.push).not.toHaveBeenCalled();
    await userEvent.click(
      within(dialog).getByRole("button", { name: en.domain.projectFilters.show }),
    );
    expect(router.push).toHaveBeenCalledWith("/projects?bhk=2");
  });
});

describe("ProjectsNoMatch", () => {
  it("says no project matches, offers the way out and is not the coming-soon state", async () => {
    renderWithMessages(<ProjectsNoMatch filters={filled} />);
    expect(screen.getByRole("heading", { name: list.noMatch.title })).toBeInTheDocument();
    expect(screen.getByText(list.noMatch.body)).toBeInTheDocument();
    expect(screen.queryByText(list.empty.title)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(router.replace).toHaveBeenCalledWith("/projects?sort=price_asc", { scroll: false });
  });
});
