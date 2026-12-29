"use client";

/**
 * ProjectFilterRail, ProjectFilterSheet: the filters of the projects page (WEB-BL-019), on a wide screen and on a phone.
 * Purpose: lets a visitor narrow the projects by name, locality (the resale page's place search, with its distances),
 *   builders (a list to tick, narrowed by typing), kind of property, BHK, maximum budget and status. Built from the same
 *   parts as the homes filters (`filters.tsx`), which cannot take a status, a name search or builders. Owner: design
 *   system. They keep only what the visitor has chosen and know nothing about web addresses or the database; the page
 *   turns the values into the address. Sort and the applied chips are drawn by the page's own bar.
 * Props: ProjectFilterRail: values (ProjectFilterValues), onChange (the whole new set, at every change; the name search
 *   reports when Enter is pressed or the box is left), builders (the builders that have projects: id, name, count),
 *   placeField (the place search box: a function of { id, values, onChange } that the page gives, as the homes filters
 *   take one; without it a plain text box stands in, as in the Design Lab), onClearAll, className (the page hides it
 *   below 1024 px). ProjectFilterSheet: values, onApply (the whole set, only when the visitor presses Show), builders,
 *   placeField, className (the page hides the button from 1024 px).
 * Responsive: the rail fills the width it is given (280 px) and is a card. The sheet is the shared bottom Sheet.
 *   Fields stack in one column at every width.
 * Accessibility: the rail is a complementary landmark named by its heading; the sheet is a dialog named "Filters" (focus
 *   trapped, Escape and the close button close it, focus returns to the button). Property type, Max budget and Status
 *   are selects with visible labels; the name search is a labelled search box; Locality is a combobox (the place search);
 *   Builders is a button that opens a labelled list of checkboxes with its own search box, and each chosen builder is a
 *   chip with a remove button named after it; BHK and the distances are groups of toggle buttons, each named "3 BHK" or
 *   "Within 5 km". The button is named "Filters, 2 applied" when filters are set. The sheet keeps its choices until Show
 *   is pressed; closing it any other way throws them away.
 * States: rail and sheet: default, filled, a place with a distance, builders chosen, nothing set. Button: with and
 *   without a count.
 * Dependencies: Sheet, Button, Chip, RemovableChip, MultiCombobox, Icon, Input, Label, Select, search-options, format
 *   helpers, next-intl.
 * Tests: project-filters.test.tsx; Design Lab "Domain" (WEB-BL-019).
 * UX reference: search screen, filters rail and sheet (the projects page reuses them; ADR-272).
 */
import { MapPin, Search, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { MultiCombobox } from "@/components/patterns/multi-combobox";
import { Sheet, SheetContent, SheetTrigger } from "@/components/patterns/sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RemovableChip } from "@/components/ui/removable-chip";
import { Select, type SelectChangeEvent } from "@/components/ui/select";
import {
  BEDROOM_CHOICES,
  BUDGET_STEPS,
  RADIUS_CHOICES_KM,
  type BedroomChoice,
} from "@/config/search-options";
import { cn } from "@/lib/cn";
import { formatPrice, type Translate } from "@/lib/format";

/** The kinds of project the page offers (the chat's kinds without "house"). */
export const PROJECT_FILTER_KINDS = ["apartment", "villa", "plot", "commercial"] as const;
export type ProjectFilterKind = (typeof PROJECT_FILTER_KINDS)[number];

/** The progress words a project can have, in the order they are offered. */
export const PROJECT_FILTER_PROGRESS = [
  "new_launch",
  "under_construction",
  "ready_to_move",
] as const;
export type ProjectFilterProgress = (typeof PROJECT_FILTER_PROGRESS)[number];

/** The words of each progress value (shared with the project card). */
export const PROGRESS_WORDS = {
  new_launch: "domain.projectCard.status.newLaunch",
  under_construction: "domain.projectCard.status.underConstruction",
  ready_to_move: "domain.projectCard.status.readyToMove",
} as const satisfies Record<ProjectFilterProgress, string>;

/** The words of each kind (shared with the homes filters). */
export const KIND_WORDS = {
  apartment: "domain.searchCard.propertyType.apartment",
  villa: "domain.searchCard.propertyType.villa",
  plot: "domain.searchCard.propertyType.plot",
  commercial: "domain.searchCard.propertyType.commercial",
} as const satisfies Record<ProjectFilterKind, string>;

/** The distance used when none was chosen: the same 5 km the resale page uses. */
const DEFAULT_RADIUS_KM = 5;

/** One builder the list offers: only builders that have projects now. */
export type ProjectBuilderOption = { id: string; name: string; count: number };

/** What the visitor has chosen. Empty text, an empty list and null mean "not set". */
export type ProjectFilterValues = {
  keyword: string;
  /** The place's name (picked from the search, or typed text, or a zone's name). */
  locality: string | null;
  /** The point of a place picked from the search; means something only while `locality` is set. */
  point: { lat: number; lng: number } | null;
  /** The distance around the point; null is the default (5 km). */
  radiusKm: number | null;
  /** The ids of the chosen builders. */
  builders: string[];
  type: ProjectFilterKind | null;
  bhk: number | null;
  max: number | null;
  status: ProjectFilterProgress | null;
};

export const NO_PROJECT_FILTERS: ProjectFilterValues = {
  keyword: "",
  locality: null,
  point: null,
  radiusKm: null,
  builders: [],
  type: null,
  bhk: null,
  max: null,
  status: null,
};

/** How many of the values are set. */
export function countProjectFilterValues(values: ProjectFilterValues): number {
  return [
    values.keyword.trim() === "" ? null : values.keyword,
    values.locality,
    values.builders.length === 0 ? null : values.builders,
    values.type,
    values.bhk,
    values.max,
    values.status,
  ].filter((value) => value !== null).length;
}

/** What the place box is given: the id of the Locality label, the values now and the way to change them. */
type ProjectPlaceFieldContext = {
  id: string;
  values: ProjectFilterValues;
  onChange: (next: ProjectFilterValues) => void;
};
type ProjectPlaceField = (field: ProjectPlaceFieldContext) => ReactNode;

type FieldsProps = {
  values: ProjectFilterValues;
  onChange: (next: ProjectFilterValues) => void;
  builders: readonly ProjectBuilderOption[];
  /** The place search box; left out in the Design Lab, where a plain text box stands in and nothing is asked of the route. */
  placeField?: ProjectPlaceField | undefined;
  /** The sheet keeps every keystroke in its draft; the rail reports the name search on Enter or leaving the box. */
  liveSearch?: boolean;
};

const SELECT_HEIGHT = "min-h-(--size-btn)";
const GROUP_LABEL = "text-small font-semibold text-ink";
const CHOSEN = "aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary";

function Field({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-2">{children}</div>;
}

/** The name search: typed text stays in the box until it is reported; a changed value from outside replaces it. */
function SearchField({
  id,
  value,
  onCommit,
  live,
}: {
  id: string;
  value: string;
  onCommit: (text: string) => void;
  live: boolean;
}) {
  const translate = useTranslations();
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setText(value);
  }
  function commit(next: string) {
    if (next.trim() !== value.trim()) onCommit(next.trim());
  }
  return (
    <Field>
      <Label htmlFor={id}>{translate("domain.projectFilters.search")}</Label>
      <Input
        id={id}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={80}
        value={text}
        leading={<Icon icon={Search} size="sm" />}
        onChange={(event) => {
          setText(event.target.value);
          if (live) onCommit(event.target.value.trim());
        }}
        onBlur={() => {
          if (!live) commit(text);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          event.preventDefault();
          commit(text);
        }}
      />
    </Field>
  );
}

/** The builders chosen, as chips under the list, each with its own remove button. */
function ChosenBuilders({
  values,
  builders,
  set,
}: {
  values: ProjectFilterValues;
  builders: readonly ProjectBuilderOption[];
  set: (patch: Partial<ProjectFilterValues>) => void;
}) {
  const translate = useTranslations();
  const chosen = values.builders.flatMap((id) => builders.find((option) => option.id === id) ?? []);
  if (chosen.length === 0) return null;
  return (
    <ul
      className="flex flex-wrap gap-2"
      aria-label={translate("domain.projectFilters.chosenBuilders")}
    >
      {chosen.map((option) => (
        <li key={option.id}>
          <RemovableChip
            removeLabel={translate("domain.projectFilters.removeBuilder", { name: option.name })}
            onRemove={() => set({ builders: values.builders.filter((id) => id !== option.id) })}
          >
            {option.name}
          </RemovableChip>
        </li>
      ))}
    </ul>
  );
}

function ProjectFilterFields({
  values,
  onChange,
  builders,
  placeField,
  liveSearch = false,
}: FieldsProps) {
  const translate = useTranslations() as unknown as Translate;
  const locale = useLocale();
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  const set = (patch: Partial<ProjectFilterValues>) => onChange({ ...values, ...patch });
  const placeNode = placeField?.({ id: id("locality"), values, onChange });
  const bhkChoices: (BedroomChoice | null)[] = [null, ...BEDROOM_CHOICES];

  return (
    <div className="flex flex-col gap-5">
      <SearchField
        id={id("search")}
        value={values.keyword}
        live={liveSearch}
        onCommit={(keyword) => set({ keyword })}
      />

      <Field>
        <Label htmlFor={id("locality")}>{translate("domain.searchCard.locality.label")}</Label>
        {placeNode ?? (
          <Input
            id={id("locality")}
            autoComplete="off"
            maxLength={80}
            placeholder={translate("domain.searchCard.locality.placeholder")}
            value={values.locality ?? ""}
            leading={<Icon icon={MapPin} size="sm" />}
            onChange={(event) => {
              const text = event.target.value;
              set({ locality: text === "" ? null : text, point: null });
            }}
          />
        )}
        <p className="text-caption text-muted">{translate("domain.filters.regionOnly")}</p>
      </Field>

      {values.locality !== null && values.point !== null ? (
        <Field>
          <span id={id("radius")} className={GROUP_LABEL}>
            {translate("domain.filters.radius.label")}
          </span>
          <div role="group" aria-labelledby={id("radius")} className="grid grid-cols-4 gap-2">
            {RADIUS_CHOICES_KM.map((choice) => (
              <Chip
                key={choice}
                aria-pressed={(values.radiusKm ?? DEFAULT_RADIUS_KM) === choice}
                aria-label={translate("domain.filters.radius.within", { count: choice })}
                onClick={() => set({ radiusKm: choice })}
                className={cn("w-full justify-center px-0", CHOSEN)}
              >
                {translate("domain.filters.radius.choice", { count: choice })}
              </Chip>
            ))}
          </div>
        </Field>
      ) : null}

      {builders.length > 0 || values.builders.length > 0 ? (
        <Field>
          <Label htmlFor={id("builders")}>{translate("domain.projectFilters.builders")}</Label>
          <MultiCombobox
            id={id("builders")}
            aria-label={translate("domain.projectFilters.builders")}
            options={builders.map((option) => ({
              value: option.id,
              label: option.name,
              hint: String(option.count),
            }))}
            selected={values.builders}
            onSelectedChange={(next) => set({ builders: next })}
            placeholder={translate("domain.projectFilters.buildersAny")}
            summary={translate("domain.projectFilters.buildersChosen", {
              count: values.builders.length,
            })}
            searchLabel={translate("domain.projectFilters.buildersSearch")}
            searchPlaceholder={translate("domain.projectFilters.buildersSearchPlaceholder")}
            noResults={translate("domain.projectFilters.buildersNone")}
          />
          <ChosenBuilders values={values} builders={builders} set={set} />
        </Field>
      ) : null}

      <Field>
        <Label htmlFor={id("type")}>{translate("domain.searchCard.propertyType.label")}</Label>
        <Select
          id={id("type")}
          className={SELECT_HEIGHT}
          value={values.type ?? ""}
          onChange={(event: SelectChangeEvent) =>
            set({
              type: PROJECT_FILTER_KINDS.find((kind) => kind === event.target.value) ?? null,
            })
          }
        >
          <option value="">{translate("domain.searchCard.propertyType.any")}</option>
          {PROJECT_FILTER_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {translate(KIND_WORDS[kind])}
            </option>
          ))}
        </Select>
      </Field>

      <Field>
        <span id={id("bhk")} className={GROUP_LABEL}>
          {translate("domain.filters.bedrooms")}
        </span>
        <div role="group" aria-labelledby={id("bhk")} className="grid grid-cols-5 gap-2">
          {bhkChoices.map((choice) => (
            <Chip
              key={choice ?? "any"}
              aria-pressed={values.bhk === choice}
              {...(choice === null
                ? {}
                : { "aria-label": translate("property.bhk", { count: choice }) })}
              onClick={() => set({ bhk: choice })}
              className={cn("w-full justify-center px-0", CHOSEN)}
            >
              {choice === null ? translate("domain.filters.bedroomsAny") : choice}
            </Chip>
          ))}
        </div>
      </Field>

      <Field>
        <Label htmlFor={id("max")}>{translate("domain.searchCard.budget.label")}</Label>
        <Select
          id={id("max")}
          className={SELECT_HEIGHT}
          value={values.max === null ? "" : String(values.max)}
          onChange={(event: SelectChangeEvent) =>
            set({
              max: BUDGET_STEPS.buy.find((rupees) => String(rupees) === event.target.value) ?? null,
            })
          }
        >
          <option value="">{translate("domain.searchCard.budget.any")}</option>
          {BUDGET_STEPS.buy.map((rupees) => (
            <option key={rupees} value={rupees}>
              {translate("domain.searchCard.budget.upTo", {
                amount: formatPrice(translate, locale, rupees),
              })}
            </option>
          ))}
        </Select>
      </Field>

      <Field>
        <Label htmlFor={id("status")}>{translate("domain.projectFilters.status")}</Label>
        <Select
          id={id("status")}
          className={SELECT_HEIGHT}
          value={values.status ?? ""}
          onChange={(event: SelectChangeEvent) =>
            set({
              status:
                PROJECT_FILTER_PROGRESS.find((status) => status === event.target.value) ?? null,
            })
          }
        >
          <option value="">{translate("domain.filters.bedroomsAny")}</option>
          {PROJECT_FILTER_PROGRESS.map((status) => (
            <option key={status} value={status}>
              {translate(PROGRESS_WORDS[status])}
            </option>
          ))}
        </Select>
      </Field>
    </div>
  );
}

type ProjectFilterRailProps = {
  values: ProjectFilterValues;
  onChange: (next: ProjectFilterValues) => void;
  builders: readonly ProjectBuilderOption[];
  placeField?: ProjectPlaceField | undefined;
  onClearAll: () => void;
  className?: string | undefined;
};

/** The filter panel on a wide screen: every change is reported at once. */
function ProjectFilterRail({
  values,
  onChange,
  builders,
  placeField,
  onClearAll,
  className,
}: ProjectFilterRailProps) {
  const translate = useTranslations();
  const headingId = useId();
  return (
    <aside
      data-slot="project-filter-rail"
      aria-labelledby={headingId}
      className={cn("flex flex-col gap-5 rounded-lg border border-line bg-surface p-5", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id={headingId} className="text-title text-ink">
          {translate("domain.filters.title")}
        </h2>
        <Button variant="ghost" size="sm" onClick={onClearAll}>
          {translate("domain.filters.clearAll")}
        </Button>
      </div>
      <ProjectFilterFields
        values={values}
        onChange={onChange}
        builders={builders}
        placeField={placeField}
      />
    </aside>
  );
}

type ProjectFilterSheetProps = {
  values: ProjectFilterValues;
  onApply: (values: ProjectFilterValues) => void;
  builders: readonly ProjectBuilderOption[];
  placeField?: ProjectPlaceField | undefined;
  className?: string | undefined;
};

/** The "Filters" button and the bottom sheet it opens. Choices apply only when Show is pressed. */
function ProjectFilterSheet({
  values,
  onApply,
  builders,
  placeField,
  className,
}: ProjectFilterSheetProps) {
  const translate = useTranslations();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ProjectFilterValues>(values);
  const applied = countProjectFilterValues(values);

  function onOpenChange(next: boolean) {
    // Each time it opens it starts from what is applied; closing any other way drops the choices.
    if (next) setDraft(values);
    setOpen(next);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetTrigger asChild>
        <Button
          variant="secondary"
          size="sm"
          iconStart={<Icon icon={SlidersHorizontal} />}
          iconEnd={
            applied > 0 ? (
              <span
                aria-hidden="true"
                className="grid h-6 min-w-6 place-items-center rounded-pill bg-primary px-2 text-caption font-bold text-on-primary"
              >
                {applied}
              </span>
            ) : undefined
          }
          className={className}
        >
          {applied > 0 ? (
            <>
              <span aria-hidden="true">{translate("domain.filters.button")}</span>
              <span className="sr-only">
                {translate("domain.filters.buttonApplied", { count: applied })}
              </span>
            </>
          ) : (
            translate("domain.filters.button")
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        title={translate("domain.filters.title")}
        closeLabel={translate("domain.filters.close")}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDraft(NO_PROJECT_FILTERS)}>
              {translate("domain.filters.clearAll")}
            </Button>
            <Button
              variant="accent"
              className="flex-1"
              onClick={() => {
                onApply(draft);
                setOpen(false);
              }}
            >
              {translate("domain.projectFilters.show")}
            </Button>
          </>
        }
      >
        <ProjectFilterFields
          liveSearch
          values={draft}
          onChange={setDraft}
          builders={builders}
          placeField={placeField}
        />
      </SheetContent>
    </Sheet>
  );
}

export { ProjectFilterFields, ProjectFilterRail, ProjectFilterSheet };
export type {
  ProjectFilterRailProps,
  ProjectFilterSheetProps,
  ProjectPlaceField,
  ProjectPlaceFieldContext,
};
