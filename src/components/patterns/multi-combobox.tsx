"use client";

/**
 * MultiCombobox: a list to choose several things from, narrowed by typing, each with a checkbox.
 * Purpose: a filter that takes more than one value, such as the builders of the projects page. Built from the same
 *   parts as Combobox: a Radix Popover, a cmdk list and a tick box. Owner: design system. For one choice use
 *   Select (a short list) or Combobox (suggestions from the server).
 * Props: options ({ value, label, hint? }), selected (the chosen values), onSelectedChange (the whole new list),
 *   aria-label (required, names the button and the list), placeholder (the button's text while nothing is chosen),
 *   summary (the button's text for the chosen ones, e.g. "2 builders"), searchLabel and searchPlaceholder (the box
 *   inside the panel), noResults (already-translated), id, className, defaultOpen (the Design Lab and tests only).
 * Responsive: the button fills its column; the panel is as wide as the button; rows are at least 52 px for touch.
 * Accessibility: the button is a haspopup listbox with aria-expanded; the panel holds a labelled search box and a
 *   multi-select listbox whose options carry aria-checked. Arrow keys move, Enter or a click toggles, Escape closes
 *   and returns to the button; typing narrows the list. The tick box is only a picture of the state (a span styled
 *   like Checkbox), because a real checkbox inside an option is a nested control; the button's name is the label
 *   followed by its visible text. The panel stays open while choosing, so several can be picked in a row.
 * States: closed (none, some chosen), open, narrowed, no results, disabled.
 * Dependencies: Popover, Input, Button, Icon, cmdk. Tests: multi-combobox.test.tsx; Design Lab "Combobox".
 * UX reference: ds-components, Fields; the projects filters rail (WEB-BL-019).
 */
import { Command } from "cmdk";
import { Check, ChevronDown, Search } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type MultiComboboxOption = { value: string; label: string; hint?: string };

type MultiComboboxProps = {
  options: readonly MultiComboboxOption[];
  selected: readonly string[];
  onSelectedChange: (next: string[]) => void;
  "aria-label": string;
  placeholder: string;
  /** The button's text while something is chosen. */
  summary: string;
  searchLabel: string;
  searchPlaceholder: string;
  noResults: string;
  id?: string;
  className?: string;
  disabled?: boolean;
  /** Start with the panel open (for the Design Lab and tests, so a state can be shown without clicking). */
  defaultOpen?: boolean;
};

/** A row matches when what was typed is part of the name (case does not matter); cmdk gives the name as a keyword. */
function contains(_value: string, search: string, keywords: string[] = []): number {
  const wanted = search.trim().toLowerCase();
  return wanted === "" || keywords.join(" ").toLowerCase().includes(wanted) ? 1 : 0;
}

function MultiCombobox({
  options,
  selected,
  onSelectedChange,
  "aria-label": ariaLabel,
  placeholder,
  summary,
  searchLabel,
  searchPlaceholder,
  noResults,
  id,
  className,
  disabled = false,
  defaultOpen = false,
}: MultiComboboxProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  const chosen = selected.length > 0;

  function toggle(value: string) {
    onSelectedChange(
      selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value],
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="secondary"
          disabled={disabled}
          aria-label={`${ariaLabel}: ${chosen ? summary : placeholder}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          data-slot="multi-combobox"
          iconEnd={<Icon icon={ChevronDown} />}
          className={cn(
            "min-h-(--size-btn) w-full justify-between px-4 text-body font-normal",
            chosen ? "text-ink" : "text-muted",
            className,
          )}
        >
          <span className="truncate">{chosen ? summary : placeholder}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        avoidCollisions={!defaultOpen}
        className="w-(--radix-popover-trigger-width) max-w-(--radix-popover-content-available-width) min-w-60 p-2"
      >
        <Command label={searchLabel} filter={contains} loop className="flex flex-col gap-2">
          <Command.Input
            asChild
            value={query}
            onValueChange={setQuery}
            // cmdk moves focus to its list when the highlighted row changes, if the focused element carries this
            // attribute; the box must keep the cursor while the reader types (the same finding as Combobox).
          >
            <Input
              cmdk-input={undefined}
              aria-label={searchLabel}
              placeholder={searchPlaceholder}
              autoComplete="off"
              leading={<Icon icon={Search} />}
            />
          </Command.Input>
          <Command.List
            label={ariaLabel}
            aria-multiselectable="true"
            className="max-h-64 overflow-y-auto"
          >
            <Command.Empty className="px-3 py-3 text-small text-muted">{noResults}</Command.Empty>
            {options.map((option) => {
              const checked = selected.includes(option.value);
              return (
                <Command.Item
                  key={option.value}
                  value={option.value}
                  keywords={[option.label]}
                  aria-checked={checked}
                  onSelect={() => toggle(option.value)}
                  className="group flex min-h-(--size-control) cursor-pointer items-center gap-3 rounded-md px-3 text-title-sm text-ink data-[selected=true]:bg-canvas-sunken"
                >
                  <span
                    aria-hidden="true"
                    data-state={checked ? "checked" : "unchecked"}
                    className="pointer-events-none grid size-(--size-check) shrink-0 place-content-center rounded-xs border-[length:var(--bw-field)] border-line-input bg-surface text-on-primary data-[state=checked]:border-primary data-[state=checked]:bg-primary"
                  >
                    {checked ? <Check className="size-4" strokeWidth={3} /> : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{option.label}</span>
                  {option.hint ? (
                    <span className="text-caption font-medium text-muted">{option.hint}</span>
                  ) : null}
                </Command.Item>
              );
            })}
          </Command.List>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

export { MultiCombobox };
export type { MultiComboboxOption, MultiComboboxProps };
