// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import { renderWithMessages } from "../../../../tests/render-intl";
import { changeField, optionTexts } from "../../../../tests/select";
import {
  countProjectFilterValues,
  NO_PROJECT_FILTERS,
  ProjectFilterRail,
  ProjectFilterSheet,
  type ProjectFilterValues,
} from "../project-filters";

const words = en.domain.filters;
const card = en.domain.searchCard;
const own = en.domain.projectFilters;
const AREAS = ["Adyar", "Porur", "Velachery"];
const ZONES = ["South Chennai"];
const ALL_AREAS = en.projects.list.allAreas;

const FILLED: ProjectFilterValues = {
  keyword: "Kadal",
  area: "Velachery",
  type: "apartment",
  bhk: 3,
  max: 1_50_00_000,
  status: "under_construction",
};

function renderRail(values: ProjectFilterValues, onChange = vi.fn(), onClearAll = vi.fn()) {
  renderWithMessages(
    <ProjectFilterRail
      values={values}
      onChange={onChange}
      onClearAll={onClearAll}
      areas={AREAS}
      zones={ZONES}
      allAreasLabel={ALL_AREAS}
    />,
  );
  return { onChange, onClearAll };
}

const search = () => screen.getByRole("searchbox", { name: own.search });
const area = () => screen.getByRole("combobox", { name: card.locality.label });
const type = () => screen.getByRole("combobox", { name: card.propertyType.label });
const budget = () => screen.getByRole("combobox", { name: card.budget.label });
const status = () => screen.getByRole("combobox", { name: own.status });

describe("ProjectFilterRail: the filters of the projects page on a wide screen (WEB-BL-019)", () => {
  it("is a landmark named by its heading, with the six fields", () => {
    renderRail(NO_PROJECT_FILTERS);
    const rail = screen.getByRole("complementary", { name: words.title });
    expect(within(rail).getByRole("heading", { level: 2, name: words.title })).toBeInTheDocument();
    expect(search()).toBeInTheDocument();
    expect(area()).toBeInTheDocument();
    expect(type()).toBeInTheDocument();
    expect(within(rail).getByRole("group", { name: words.bedrooms })).toBeInTheDocument();
    expect(budget()).toBeInTheDocument();
    expect(status()).toBeInTheDocument();
    // Sort belongs to the bar above the list.
    expect(screen.queryByRole("combobox", { name: words.sortLabel })).not.toBeInTheDocument();
  });

  it("shows the values it is given", () => {
    renderRail(FILLED);
    expect(search()).toHaveValue("Kadal");
    expect(area()).toHaveValue("Velachery");
    expect(type()).toHaveValue("apartment");
    expect(budget()).toHaveValue("15000000");
    expect(status()).toHaveValue("under_construction");
    expect(screen.getByRole("button", { name: "3 BHK" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers All areas, then the zones, then the areas that have projects", async () => {
    renderRail(NO_PROJECT_FILTERS);
    expect(await optionTexts(area())).toEqual([ALL_AREAS, ...ZONES, ...AREAS]);
  });

  it("keeps an area from the address that has no project now, so the box never shows another", async () => {
    renderRail({ ...NO_PROJECT_FILTERS, area: "Anna Nagar" });
    expect(area()).toHaveValue("Anna Nagar");
    expect(await optionTexts(area())).toEqual([ALL_AREAS, "Anna Nagar", ...ZONES, ...AREAS]);
  });

  it("offers the four kinds of project, the resale page's sale budgets and the three statuses", async () => {
    renderRail(NO_PROJECT_FILTERS);
    expect(await optionTexts(type())).toEqual([
      card.propertyType.any,
      card.propertyType.apartment,
      card.propertyType.villa,
      card.propertyType.plot,
      card.propertyType.commercial,
    ]);
    expect(await optionTexts(budget())).toEqual([
      card.budget.any,
      "Up to ₹50 L",
      "Up to ₹75 L",
      "Up to ₹1 Cr",
      "Up to ₹1.5 Cr",
      "Up to ₹2 Cr",
      "Up to ₹3 Cr",
    ]);
    expect(await optionTexts(status())).toEqual([
      words.bedroomsAny,
      en.domain.projectCard.status.newLaunch,
      en.domain.projectCard.status.underConstruction,
      en.domain.projectCard.status.readyToMove,
    ]);
  });

  it("reports every choice at once, as the whole new set", async () => {
    const { onChange } = renderRail(NO_PROJECT_FILTERS);
    await changeField(area(), "Adyar");
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, area: "Adyar" });
    await changeField(type(), card.propertyType.villa);
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, type: "villa" });
    await changeField(budget(), "Up to ₹75 L");
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, max: 75_00_000 });
    await changeField(status(), en.domain.projectCard.status.readyToMove);
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, status: "ready_to_move" });
    await userEvent.click(screen.getByRole("button", { name: "2 BHK" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, bhk: 2 });
  });

  it("clears one choice when its Any option is picked", async () => {
    const { onChange } = renderRail(FILLED);
    await changeField(area(), ALL_AREAS);
    expect(onChange).toHaveBeenLastCalledWith({ ...FILLED, area: null });
    await userEvent.click(screen.getByRole("button", { name: words.bedroomsAny }));
    expect(onChange).toHaveBeenLastCalledWith({ ...FILLED, bhk: null });
  });

  it("reports the name search on Enter and when the box is left, not at every key", async () => {
    const { onChange } = renderRail(NO_PROJECT_FILTERS);
    await userEvent.type(search(), "  Nila ");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, keyword: "Nila" });
    onChange.mockClear();
    await userEvent.type(search(), "x");
    fireEvent.blur(search());
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, keyword: "Nila x" });
  });

  it("reports nothing when the search text has not changed", async () => {
    const { onChange } = renderRail({ ...NO_PROJECT_FILTERS, keyword: "Nila" });
    await userEvent.click(search());
    await userEvent.keyboard("{Enter}");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("limits the search to 80 characters", () => {
    renderRail(NO_PROJECT_FILTERS);
    expect(search()).toHaveAttribute("maxlength", "80");
  });

  it("hands Clear all to the page", async () => {
    const { onClearAll } = renderRail(FILLED);
    await userEvent.click(screen.getByRole("button", { name: words.clearAll }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});

describe("countProjectFilterValues", () => {
  it("counts what is set and ignores a blank search", () => {
    expect(countProjectFilterValues(NO_PROJECT_FILTERS)).toBe(0);
    expect(countProjectFilterValues({ ...NO_PROJECT_FILTERS, keyword: "   " })).toBe(0);
    expect(countProjectFilterValues(FILLED)).toBe(6);
  });
});

function renderSheet(values: ProjectFilterValues, onApply = vi.fn()) {
  renderWithMessages(
    <ProjectFilterSheet
      values={values}
      onApply={onApply}
      areas={AREAS}
      zones={ZONES}
      allAreasLabel={ALL_AREAS}
    />,
  );
  return onApply;
}

describe("ProjectFilterSheet: the Filters button and the bottom sheet (WEB-BL-019)", () => {
  it("is a plain Filters button with nothing set, and says how many are applied otherwise", () => {
    renderSheet(NO_PROJECT_FILTERS);
    expect(screen.getByRole("button", { name: words.button })).toBeInTheDocument();
  });

  it("names the count in the button", () => {
    renderSheet(FILLED);
    expect(screen.getByRole("button", { name: "Filters, 6 applied" })).toBeInTheDocument();
  });

  it("opens a dialog with the same fields and keeps the choices until Show projects is pressed", async () => {
    const onApply = renderSheet(NO_PROJECT_FILTERS);
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    expect(within(dialog).getByRole("searchbox", { name: own.search })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "4 BHK" }));
    await userEvent.type(within(dialog).getByRole("searchbox", { name: own.search }), "Olive");
    expect(onApply).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: own.show }));
    expect(onApply).toHaveBeenCalledWith({ ...NO_PROJECT_FILTERS, bhk: 4, keyword: "Olive" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("throws the choices away when it is closed another way", async () => {
    const onApply = renderSheet(NO_PROJECT_FILTERS);
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(within(dialog).getByRole("button", { name: "2 BHK" }));
    await userEvent.keyboard("{Escape}");
    expect(onApply).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const reopened = await screen.findByRole("dialog", { name: words.title });
    expect(within(reopened).getByRole("button", { name: "2 BHK" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("resets the fields with Clear all and stays open", async () => {
    const onApply = renderSheet(FILLED);
    await userEvent.click(screen.getByRole("button", { name: "Filters, 6 applied" }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(within(dialog).getByRole("button", { name: words.clearAll }));
    expect(within(dialog).getByRole("searchbox", { name: own.search })).toHaveValue("");
    await userEvent.click(within(dialog).getByRole("button", { name: own.show }));
    expect(onApply).toHaveBeenCalledWith(NO_PROJECT_FILTERS);
  });
});
