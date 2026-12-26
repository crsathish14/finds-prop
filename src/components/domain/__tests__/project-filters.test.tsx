// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from "@testing-library/react";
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
  type ProjectPlaceField,
  type ProjectPlaceFieldContext,
} from "../project-filters";

const words = en.domain.filters;
const card = en.domain.searchCard;
const own = en.domain.projectFilters;
const BUILDERS = [
  { id: "kadal", name: "Kadal Homes", count: 4 },
  { id: "nila", name: "Nila Habitats", count: 1 },
  { id: "olive", name: "Olive Builders", count: 3 },
];
const POINT = { lat: 12.9791, lng: 80.2212 };

const FILLED: ProjectFilterValues = {
  keyword: "Kadal",
  locality: "Velachery",
  point: POINT,
  radiusKm: 10,
  builders: ["kadal", "olive"],
  type: "apartment",
  bhk: 3,
  max: 1_50_00_000,
  status: "under_construction",
};

function renderRail(
  values: ProjectFilterValues,
  onChange = vi.fn(),
  onClearAll = vi.fn(),
  placeField?: ProjectPlaceField,
) {
  renderWithMessages(
    <ProjectFilterRail
      values={values}
      onChange={onChange}
      onClearAll={onClearAll}
      builders={BUILDERS}
      placeField={placeField}
    />,
  );
  return { onChange, onClearAll };
}

const search = () => screen.getByRole("searchbox", { name: own.search });
const locality = () => screen.getByRole("textbox", { name: card.locality.label });
const builders = () => screen.getByRole("button", { name: new RegExp(`^${own.builders}: `) });
const type = () => screen.getByRole("combobox", { name: card.propertyType.label });
const budget = () => screen.getByRole("combobox", { name: card.budget.label });
const status = () => screen.getByRole("combobox", { name: own.status });

describe("ProjectFilterRail: the filters of the projects page on a wide screen (WEB-BL-019)", () => {
  it("is a landmark named by its heading, with the seven fields", () => {
    renderRail(NO_PROJECT_FILTERS);
    const rail = screen.getByRole("complementary", { name: words.title });
    expect(within(rail).getByRole("heading", { level: 2, name: words.title })).toBeInTheDocument();
    expect(search()).toBeInTheDocument();
    expect(locality()).toBeInTheDocument();
    expect(builders()).toBeInTheDocument();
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
    expect(locality()).toHaveValue("Velachery");
    expect(builders()).toHaveTextContent("2 builders");
    expect(type()).toHaveValue("apartment");
    expect(budget()).toHaveValue("15000000");
    expect(status()).toHaveValue("under_construction");
    expect(screen.getByRole("button", { name: "3 BHK" })).toHaveAttribute("aria-pressed", "true");
  });

  it("has no area dropdown: the locality is a text box (the page gives the place search box)", () => {
    renderRail(NO_PROJECT_FILTERS);
    expect(screen.queryByRole("combobox", { name: card.locality.label })).not.toBeInTheDocument();
    expect(locality()).toHaveAttribute("placeholder", card.locality.placeholder);
    expect(screen.getByText(words.regionOnly)).toBeInTheDocument();
  });

  it("draws the place box the page gives, with the id of the Locality label and the values", async () => {
    const seen: ProjectPlaceFieldContext[] = [];
    const placeField: ProjectPlaceField = (field) => {
      seen.push(field);
      return <input id={field.id} aria-label="Place box" />;
    };
    const { onChange } = renderRail(FILLED, vi.fn(), vi.fn(), placeField);
    expect(screen.getByRole("textbox", { name: "Place box" })).toBeInTheDocument();
    const field = seen[0];
    expect(screen.getByText(card.locality.label)).toHaveAttribute("for", field?.id);
    expect(field?.values).toEqual(FILLED);
    field?.onChange({ ...FILLED, locality: "Adyar", point: null });
    expect(onChange).toHaveBeenLastCalledWith({ ...FILLED, locality: "Adyar", point: null });
  });

  it("offers the Search within distances only for a place with a point, and reports the choice", async () => {
    const { onChange } = renderRail(FILLED);
    const group = screen.getByRole("group", { name: words.radius.label });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
    expect(within(group).getByRole("button", { name: "Within 10 km" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await userEvent.click(within(group).getByRole("button", { name: "Within 2 km" }));
    expect(onChange).toHaveBeenLastCalledWith({ ...FILLED, radiusKm: 2 });
  });

  it("marks 5 km while no distance was chosen, and shows no distances without a point", () => {
    renderRail({ ...FILLED, radiusKm: null });
    expect(screen.getByRole("button", { name: "Within 5 km" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    cleanup();
    renderRail({ ...FILLED, point: null });
    expect(screen.queryByRole("group", { name: words.radius.label })).not.toBeInTheDocument();
  });

  it("typing a locality in the stand-in box sets the text and takes the point off", () => {
    const { onChange } = renderRail(FILLED);
    fireEvent.change(locality(), { target: { value: "South Chennai" } });
    expect(onChange).toHaveBeenLastCalledWith({
      ...FILLED,
      locality: "South Chennai",
      point: null,
    });
    fireEvent.change(locality(), { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...FILLED, locality: null, point: null });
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
    // The name, the place, the builders (one filter), the kind, the BHK, the budget and the status.
    expect(countProjectFilterValues(FILLED)).toBe(7);
    expect(countProjectFilterValues({ ...NO_PROJECT_FILTERS, builders: ["kadal", "nila"] })).toBe(
      1,
    );
  });
});

function renderSheet(values: ProjectFilterValues, onApply = vi.fn()) {
  renderWithMessages(<ProjectFilterSheet values={values} onApply={onApply} builders={BUILDERS} />);
  return onApply;
}

describe("ProjectFilterSheet: the Filters button and the bottom sheet (WEB-BL-019)", () => {
  it("is a plain Filters button with nothing set, and says how many are applied otherwise", () => {
    renderSheet(NO_PROJECT_FILTERS);
    expect(screen.getByRole("button", { name: words.button })).toBeInTheDocument();
  });

  it("names the count in the button", () => {
    renderSheet(FILLED);
    expect(screen.getByRole("button", { name: "Filters, 7 applied" })).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: "Filters, 7 applied" }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(within(dialog).getByRole("button", { name: words.clearAll }));
    expect(within(dialog).getByRole("searchbox", { name: own.search })).toHaveValue("");
    await userEvent.click(within(dialog).getByRole("button", { name: own.show }));
    expect(onApply).toHaveBeenCalledWith(NO_PROJECT_FILTERS);
  });
});

describe("Builders: a list to tick, narrowed by typing, with a chip for each one chosen", () => {
  const search = () => screen.getByRole("combobox", { name: own.buildersSearch });

  it("shows the placeholder while none is chosen and offers each builder with its project count", async () => {
    renderRail(NO_PROJECT_FILTERS);
    expect(builders()).toHaveTextContent(own.buildersAny);
    await userEvent.click(builders());
    const list = await screen.findByRole("listbox");
    const options = within(list).getAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "Kadal Homes4",
      "Nila Habitats1",
      "Olive Builders3",
    ]);
    expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual([
      "false",
      "false",
      "false",
    ]);
  });

  it("narrows the list as the visitor types, whatever the case", async () => {
    renderRail(NO_PROJECT_FILTERS);
    await userEvent.click(builders());
    await userEvent.type(search(), "OLIVE");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Olive Builders3",
    ]);
    await userEvent.clear(search());
    await userEvent.type(search(), "zzz");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText(own.buildersNone)).toBeInTheDocument();
  });

  it("lets several be chosen in a row, reporting the whole list each time, and keeps the list open", async () => {
    const { onChange } = renderRail(NO_PROJECT_FILTERS);
    await userEvent.click(builders());
    await userEvent.click(await screen.findByRole("option", { name: /Kadal Homes/ }));
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, builders: ["kadal"] });
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("marks the chosen ones, unticks one when it is picked again, and a chip for each is removable", async () => {
    const { onChange } = renderRail({ ...NO_PROJECT_FILTERS, builders: ["kadal", "olive"] });
    const chips = screen.getByRole("list", { name: own.chosenBuilders });
    expect(
      within(chips)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Kadal Homes", "Olive Builders"]);
    await userEvent.click(
      within(chips).getByRole("button", { name: "Remove builder: Kadal Homes" }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, builders: ["olive"] });
    onChange.mockClear();
    await userEvent.click(builders());
    const checked = (await screen.findAllByRole("option")).map((option) =>
      option.getAttribute("aria-checked"),
    );
    expect(checked).toEqual(["true", "false", "true"]);
    await userEvent.click(screen.getByRole("option", { name: /Olive Builders/ }));
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, builders: ["kadal"] });
  });

  it("is operated by keyboard: arrows move, Enter ticks, Escape closes and returns to the button", async () => {
    const { onChange } = renderRail(NO_PROJECT_FILTERS);
    builders().focus();
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("listbox");
    expect(search()).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onChange).toHaveBeenLastCalledWith({ ...NO_PROJECT_FILTERS, builders: ["nila"] });
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(builders()).toHaveFocus();
  });

  it("is left out when the city has no builder with projects", () => {
    renderWithMessages(
      <ProjectFilterRail
        values={NO_PROJECT_FILTERS}
        onChange={vi.fn()}
        onClearAll={vi.fn()}
        builders={[]}
      />,
    );
    expect(
      screen.queryByRole("button", { name: new RegExp(`^${own.builders}: `) }),
    ).not.toBeInTheDocument();
  });

  it("is in the phone sheet too, kept as a draft until Show projects is pressed", async () => {
    const onApply = renderSheet(NO_PROJECT_FILTERS);
    await userEvent.click(screen.getByRole("button", { name: words.button }));
    const dialog = await screen.findByRole("dialog", { name: words.title });
    await userEvent.click(
      within(dialog).getByRole("button", { name: new RegExp(`^${own.builders}: `) }),
    );
    await userEvent.click(await screen.findByRole("option", { name: /Nila Habitats/ }));
    expect(onApply).not.toHaveBeenCalled();
    await userEvent.keyboard("{Escape}");
    expect(within(dialog).getByText("Nila Habitats")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: own.show }));
    expect(onApply).toHaveBeenCalledWith({ ...NO_PROJECT_FILTERS, builders: ["nila"] });
  });
});
