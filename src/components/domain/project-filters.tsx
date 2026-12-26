"use client";

/**
 * ProjectFilterRail, ProjectFilterSheet: the filters of the projects page (WEB-BL-019), on a wide screen and on a phone.
 * Purpose: lets a visitor narrow the projects by name, area, kind of property, BHK, maximum budget and status. Built from
 *   the same parts as the homes filters (`filters.tsx`), which cannot take a status or a name search. Owner: design system.
 *   They keep only what the visitor has chosen and know nothing about web addresses or the database; the page turns the
 *   values into the address. Sort and the applied chips are drawn by the page's own bar.
 * Props: ProjectFilterRail: values (ProjectFilterValues), onChange (the whole new set, at every change; the name search
 *   reports when Enter is pressed or the box is left), areas (the names for the Area list: only areas that have projects),
 *   zones (zone names such as "South Chennai", listed before the areas), allAreasLabel (the first option), onClearAll,
 *   className (the page hides it below 1024 px). ProjectFilterSheet: values, onApply (the whole set, only when the visitor
 *   presses Show), areas, zones, allAreasLabel, onClearAll, className (the page hides the button from 1024 px).
 * Responsive: the rail fills the width it is given (280 px) and is a card. The sheet is the shared bottom Sheet.
 *   Fields stack in one column at every width.
 * Accessibility: the rail is a complementary landmark named by its heading; the sheet is a dialog named "Filters" (focus
 *   trapped, Escape and the close button close it, focus returns to the button). Area, Property type, Max budget and
 *   Status are selects with visible labels; the name search is a labelled search box; BHK is a group of toggle buttons,
 *   each named "3 BHK". The button is named "Filters, 2 applied" when filters are set. The sheet keeps its choices until
 *   Show is pressed; closing it any other way throws them away.
 * States: rail and sheet: default, filled, nothing set. Button: with and without a count.
 * Dependencies: Sheet, Button, Chip, Icon, Input, Label, Select, search-options, format helpers, next-intl.
 * Tests: project-filters.test.tsx; Design Lab "Domain" (WEB-BL-019).
 * UX reference: search screen, filters rail and sheet (the projects page reuses them; ADR-272).
 */
import { Search, SlidersHorizontal } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { Sheet, SheetContent, SheetTrigger } from "@/components/patterns/sheet";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, type SelectChangeEvent } from "@/components/ui/select";
import { BEDROOM_CHOICES, BUDGET_STEPS, type BedroomChoice } from "@/config/search-options";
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

/** What the visitor has chosen. Empty text and null mean "not set". */
export type ProjectFilterValues = {
  keyword: string;
  area: string | null;
  type: ProjectFilterKind | null;
  bhk: number | null;
  max: number | null;
  status: ProjectFilterProgress | null;
};

export const NO_PROJECT_FILTERS: ProjectFilterValues = {
  keyword: "",
  area: null,
  type: null,
  bhk: null,
  max: null,
  status: null,
};

/** How many of the values are set. */
export function countProjectFilterValues(values: ProjectFilterValues): number {
  return [
    values.keyword.trim() === "" ? null : values.keyword,
    values.area,
    values.type,
    values.bhk,
    values.max,
    values.status,
  ].filter((value) => value !== null).length;
}

type FieldsProps = {
  values: ProjectFilterValues;
  onChange: (next: ProjectFilterValues) => void;
  areas: readonly string[];
  zones: readonly string[];
  allAreasLabel: string;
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

function ProjectFilterFields({
  values,
  onChange,
  areas,
  zones,
  allAreasLabel,
  liveSearch = false,
}: FieldsProps) {
  const translate = useTranslations() as unknown as Translate;
  const locale = useLocale();
  const ids = useId();
  const id = (name: string) => `${ids}-${name}`;
  const set = (patch: Partial<ProjectFilterValues>) => onChange({ ...values, ...patch });
  // An area from the address that has no project now is kept in the list, so the box never lies.
  const names = [...zones, ...areas];
  const list =
    values.area !== null && !names.includes(values.area) ? [values.area, ...names] : names;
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
        <Label htmlFor={id("area")}>{translate("domain.searchCard.locality.label")}</Label>
        <Select
          id={id("area")}
          className={SELECT_HEIGHT}
          value={values.area ?? ""}
          onChange={(event: SelectChangeEvent) =>
            set({ area: event.target.value === "" ? null : event.target.value })
          }
        >
          <option value="">{allAreasLabel}</option>
          {list.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </Select>
      </Field>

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
  areas: readonly string[];
  zones?: readonly string[];
  allAreasLabel: string;
  onClearAll: () => void;
  className?: string | undefined;
};

/** The filter panel on a wide screen: every change is reported at once. */
function ProjectFilterRail({
  values,
  onChange,
  areas,
  zones = [],
  allAreasLabel,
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
        areas={areas}
        zones={zones}
        allAreasLabel={allAreasLabel}
      />
    </aside>
  );
}

type ProjectFilterSheetProps = {
  values: ProjectFilterValues;
  onApply: (values: ProjectFilterValues) => void;
  areas: readonly string[];
  zones?: readonly string[];
  allAreasLabel: string;
  className?: string | undefined;
};

/** The "Filters" button and the bottom sheet it opens. Choices apply only when Show is pressed. */
function ProjectFilterSheet({
  values,
  onApply,
  areas,
  zones = [],
  allAreasLabel,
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
          areas={areas}
          zones={zones}
          allAreasLabel={allAreasLabel}
        />
      </SheetContent>
    </Sheet>
  );
}

export { ProjectFilterFields, ProjectFilterRail, ProjectFilterSheet };
export type { ProjectFilterRailProps, ProjectFilterSheetProps };
