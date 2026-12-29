/**
 * ProjectStepPrice: step 3 of the builder's project flow, "Price and size".
 * Purpose: one price with a live line "Buyers will see: ...", the price type in short words with the long explanation
 *   as help, and the size boxes that apply to the kind of project: BHK, the area range, towers and floors, land area and
 *   the two rent amounts (builder posting plan section 3, ADR-254). Owner: design system. It holds no state: the page
 *   keeps the values, works out which boxes apply (ADR-148, ADR-214, ADR-233) and formats the line buyers will see
 *   with `src/lib/format.ts`.
 * Props: values, errors, onChange, disabled (as ProjectStepBaseProps), options ({ priceTypes }, each { value, label,
 *   hint? }[]: the label is the short name and the hint is the long explanation, said under the box for the one
 *   chosen), applies ({ rentAmounts, area, bedrooms, towersAndFloors }), buyersSee (the line buyers will see, already
 *   formatted, or null while there is no price), words, className.
 * Responsive: one column on phones, two from 768 px.
 * Accessibility: every box has a visible label tied to it; the "Buyers will see" line is a polite status, so a screen
 *   reader hears it change while the builder types; the BHK choices are a named group of checkboxes.
 * States: empty (the line asks for a price), filled, rent, plot, with errors, saving (all off).
 * Dependencies: ProjectStepFrame, FormField, Input, Select, Checkbox, Label.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-project-form screen (Basics section: price, area, BHK).
 */
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { FormField } from "@/components/patterns/form-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";

/** The bedroom counts offered; a project that has another count keeps it and shows it too. */
const BHK_CHOICES = [1, 2, 3, 4, 5];

type ProjectStepPriceProps = ProjectStepBaseProps & {
  options: { priceTypes: { value: string; label: string; hint?: string }[] };
  applies: {
    rentAmounts: boolean;
    area: boolean;
    bedrooms: boolean;
    towersAndFloors: boolean;
  };
  buyersSee: string | null;
  words: {
    title: string;
    intro: string;
    price: string;
    /** Said before the line: "Buyers will see:". */
    buyersSee: string;
    /** Said in place of the line while there is no price. */
    buyersSeeEmpty: string;
    priceType: string;
    /** Said under the price type before one is chosen. */
    priceTypeHelp: string;
    unset: string;
    securityDeposit: string;
    securityDepositHint: string;
    maintenancePerMonth: string;
    maintenancePerMonthHint: string;
    areaMin: string;
    areaMax: string;
    bhk: string;
    landArea: string;
    towerCount: string;
    towerCountHint: string;
    floorCount: string;
    floorCountHint: string;
    /** "(optional)". */
    optional: string;
  };
  className?: string;
};

function ProjectStepPrice({
  values,
  errors = {},
  onChange,
  disabled = false,
  options,
  applies,
  buyersSee,
  words,
  className,
}: ProjectStepPriceProps) {
  const problem = (name: keyof typeof errors) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  const optional = { optionalLabel: words.optional };
  const chosenType = options.priceTypes.find((option) => option.value === values.priceType);
  const bhkShown = [...new Set([...BHK_CHOICES, ...values.bhkOptions])].sort(
    (first, second) => first - second,
  );
  const toggleBhk = (count: number) =>
    onChange(
      "bhkOptions",
      values.bhkOptions.includes(count)
        ? values.bhkOptions.filter((one) => one !== count)
        : [...values.bhkOptions, count].sort((first, second) => first - second),
    );
  const text = (
    name:
      | "price"
      | "securityDeposit"
      | "maintenancePerMonth"
      | "areaMinSqft"
      | "areaMaxSqft"
      | "towerCount"
      | "floorCount"
      | "landAreaAcres",
    mode: "numeric" | "decimal" = "numeric",
  ) => ({
    value: values[name],
    disabled,
    inputMode: mode,
    autoComplete: "off",
    onChange: (event: { target: { value: string } }) => onChange(name, event.target.value),
  });
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      <div className="grid gap-5 md:grid-cols-2">
        <FormField label={words.price} required {...problem("price")}>
          <Input {...text("price")} />
        </FormField>
        <FormField
          label={words.priceType}
          required
          hint={chosenType?.hint ?? words.priceTypeHelp}
          {...problem("priceType")}
        >
          <Select
            value={values.priceType}
            disabled={disabled}
            onChange={(event) => onChange("priceType", event.target.value)}
          >
            <option value="">{words.unset}</option>
            {options.priceTypes.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>
        <p
          aria-live="polite"
          className="rounded-lg bg-primary-tint px-4 py-3 text-body text-ink md:col-span-2"
        >
          {buyersSee ? (
            <>
              <span className="font-semibold">{words.buyersSee}</span> {buyersSee}
            </>
          ) : (
            <span className="text-muted">{words.buyersSeeEmpty}</span>
          )}
        </p>
        {applies.rentAmounts ? (
          <>
            <FormField
              label={words.securityDeposit}
              hint={words.securityDepositHint}
              {...optional}
              {...problem("securityDeposit")}
            >
              <Input {...text("securityDeposit")} />
            </FormField>
            <FormField
              label={words.maintenancePerMonth}
              hint={words.maintenancePerMonthHint}
              {...optional}
              {...problem("maintenancePerMonth")}
            >
              <Input {...text("maintenancePerMonth")} />
            </FormField>
          </>
        ) : null}
        {applies.area ? (
          <>
            <FormField label={words.areaMin} required {...problem("areaMinSqft")}>
              <Input {...text("areaMinSqft", "decimal")} />
            </FormField>
            <FormField label={words.areaMax} required {...problem("areaMaxSqft")}>
              <Input {...text("areaMaxSqft", "decimal")} />
            </FormField>
          </>
        ) : null}
        {applies.bedrooms ? (
          <fieldset className="flex min-w-0 flex-col gap-2 md:col-span-2">
            <legend className="mb-2 text-small font-semibold text-ink">
              {words.bhk} <span className="font-normal text-muted">{words.optional}</span>
            </legend>
            <div className="flex flex-wrap gap-x-6 gap-y-3">
              {bhkShown.map((count) => (
                <Label key={count} className="flex items-center gap-2 font-medium">
                  <Checkbox
                    checked={values.bhkOptions.includes(count)}
                    disabled={disabled}
                    onCheckedChange={() => toggleBhk(count)}
                  />
                  {count}
                </Label>
              ))}
            </div>
            {errors.bhkOptions ? (
              <p className="text-caption font-semibold text-danger">{errors.bhkOptions}</p>
            ) : null}
          </fieldset>
        ) : null}
        {applies.towersAndFloors ? (
          <>
            <FormField
              label={words.towerCount}
              hint={words.towerCountHint}
              {...optional}
              {...problem("towerCount")}
            >
              <Input {...text("towerCount")} />
            </FormField>
            <FormField
              label={words.floorCount}
              hint={words.floorCountHint}
              {...optional}
              {...problem("floorCount")}
            >
              <Input {...text("floorCount")} />
            </FormField>
          </>
        ) : null}
        <FormField label={words.landArea} {...optional} {...problem("landAreaAcres")}>
          <Input {...text("landAreaAcres", "decimal")} />
        </FormField>
      </div>
    </ProjectStepFrame>
  );
}

export { ProjectStepPrice };
export type { ProjectStepPriceProps };
