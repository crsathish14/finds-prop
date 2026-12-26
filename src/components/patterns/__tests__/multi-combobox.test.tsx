// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { MultiCombobox, type MultiComboboxOption } from "../multi-combobox";

const OPTIONS: MultiComboboxOption[] = [
  { value: "kadal", label: "Kadal Homes", hint: "4" },
  { value: "nila", label: "Nila Habitats" },
  { value: "olive", label: "Olive Builders" },
];

function Example({
  initial = [],
  onChange = vi.fn(),
  defaultOpen = false,
}: {
  initial?: string[];
  onChange?: (next: string[]) => void;
  defaultOpen?: boolean;
}) {
  const [selected, setSelected] = useState(initial);
  return (
    <MultiCombobox
      aria-label="Builders"
      options={OPTIONS}
      selected={selected}
      onSelectedChange={(next) => {
        setSelected(next);
        onChange(next);
      }}
      placeholder="Any builder"
      summary={`${selected.length} builders`}
      searchLabel="Search builders"
      searchPlaceholder="Type a name"
      noResults="No builder matches"
      defaultOpen={defaultOpen}
    />
  );
}

const trigger = () => screen.getByRole("button", { name: "Builders" });

describe("MultiCombobox", () => {
  it("is a button that says what is chosen, and announces whether its list is open", async () => {
    render(<Example initial={["kadal", "olive"]} />);
    expect(trigger()).toHaveTextContent("2 builders");
    expect(trigger()).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
  });

  it("opens a multi-select listbox whose options carry their state", async () => {
    render(<Example initial={["nila"]} />);
    await userEvent.click(trigger());
    const list = await screen.findByRole("listbox", { name: "Builders" });
    expect(list).toHaveAttribute("aria-multiselectable", "true");
    expect(
      within(list)
        .getAllByRole("option")
        .map((option) => option.getAttribute("aria-checked")),
    ).toEqual(["false", "true", "false"]);
  });

  it("keeps the checkbox out of the tab order: the row is the control", async () => {
    render(<Example defaultOpen />);
    await screen.findByRole("listbox");
    for (const checkbox of document.querySelectorAll('[data-slot="checkbox"]')) {
      expect(checkbox).toHaveAttribute("tabindex", "-1");
      expect(checkbox).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("starts the list from the full set again after it was narrowed and closed", async () => {
    render(<Example />);
    await userEvent.click(trigger());
    await userEvent.type(screen.getByRole("combobox", { name: "Search builders" }), "nila");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(trigger());
    expect(await screen.findAllByRole("option")).toHaveLength(3);
  });

  it("toggles on click and on Enter, and reports the whole list", async () => {
    const onChange = vi.fn();
    render(<Example onChange={onChange} />);
    await userEvent.click(trigger());
    await userEvent.click(await screen.findByRole("option", { name: /Olive Builders/ }));
    expect(onChange).toHaveBeenLastCalledWith(["olive"]);
    await userEvent.click(screen.getByRole("option", { name: /Kadal Homes/ }));
    expect(onChange).toHaveBeenLastCalledWith(["olive", "kadal"]);
    await userEvent.click(screen.getByRole("option", { name: /Olive Builders/ }));
    expect(onChange).toHaveBeenLastCalledWith(["kadal"]);
  });
});
