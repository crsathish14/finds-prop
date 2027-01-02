/**
 * ProjectFields: the sections of the project form: Basics, Location, RERA, Details, (Media) and SEO.
 * Purpose: what the admin and a builder type to describe a project (S7-T02, FR-ADM-04, FR-BLD-02). Owner: design
 *   system. It holds no state: the page keeps the values and the errors and passes the words, already translated.
 *   Numbers are typed as text (the server reads "78,00,000" too), and "" means not set. The possession box is a month
 *   ("2026-10"). Which boxes show depends on the kind of project (ADR-148): the page works that out and passes it as
 *   `applies`.
 * Props: values (every box: text boxes as text, bhkOptions as numbers, advantages, nearby and amenities as lists,
 *   reraStatus as registered, applied or not_applicable), errors (the message of each box with a problem, by box), onChange (box, value),
 *   options ({ builders?, projectTypes, propertyTypes, statuses }, each { value, label }[]; give builders only for the
 *   admin: that is what shows the Builder box; offerTypes and priceTypes are the choices that fit what is chosen above
 *   them), applies ({ offerType, bedrooms, area, possession, towersAndFloors }: which of those boxes show), amenitySuggestions (phrases offered under Amenities), slugLocked
 *   (a builder cannot change the page address of an approved project), media (what goes in the Media section;
 *   leave it out and the section is not shown), placePicker (the place search box of the Location section, a component
 *   the page gives: choosing a place writes the Address box and the latitude and longitude boxes, which stay editable;
 *   it never writes the City, a list of districts chosen by hand; left out, the boxes are typed alone: ADR-140), disabled (while saving), words (the headings, labels, hints and
 *   the tag list's words), className.
 * Responsive: one column on phones, two from 768 px; the sections are cards stacked one above the other.
 * Accessibility: every box has a visible label tied to it; hints and errors are read with the box; an error also shows
 *   an icon; the BHK choices are a named group of checkboxes; the RERA list swaps the box under it: the number,
 *   the day the builder applied, or why RERA does not apply.
 * States: empty, filled, with errors, saving (all disabled), builder mode (no Builder box), page address locked.
 * Dependencies: FormSection, FormField, TagListField, Input, Textarea, Select, Checkbox, Switch, Label, cn.
 *   Tests: project-form-parts.test.tsx; Design Lab "Admin" (S7-T02).
 * UX reference: admin-project-form screen (Basics, Location, RERA, Details, Media, SEO), builder-project-form screen.
 */
import type { ReactNode } from "react";
import { formatCoordinate, type PlacePickerComponent } from "@/components/domain/place-picker";
import { FormField } from "@/components/patterns/form-field";
import { FormSection } from "@/components/patterns/form-section";
import { TagListField, type TagListWords } from "@/components/patterns/tag-list-field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type ProjectFieldValues = {
  name: string;
  builderId: string;
  projectType: string;
  propertyType: string;
  /** "sale" or "rent" (ADR-214: a residential project may be for rent too) */
  offerType: string;
  /** "new", "resale" or "" (ADR-275): a project for sale. The stepped flow asks it; this form does not. */
  saleType: string;
  /** "investment" or "ready_to_build"; "" unless the property type is a plot */
  plotStatus: string;
  /** "duplex", "row_house" or "individual"; "" unless the property type is a villa */
  villaType: string;
  projectStatus: string;
  price: string;
  priceType: string;
  /** Whole rupees, or ""; only for a project for rent (ADR-214) */
  securityDeposit: string;
  /** Whole rupees a month, or ""; only for a project for rent (ADR-214) */
  maintenancePerMonth: string;
  areaMinSqft: string;
  areaMaxSqft: string;
  bhkOptions: number[];
  landAreaAcres: string;
  /** Towers or blocks (1 to 50), or ""; only for an apartment, a flat or an office (ADR-233) */
  towerCount: string;
  /** Floors above the ground floor, the N of "G + N" (1 to 120), or ""; same kinds as towerCount */
  floorCount: string;
  /** yyyy-mm, or "" */
  possessionDate: string;
  contactPhone: string;
  city: string;
  locality: string;
  address: string;
  latitude: string;
  longitude: string;
  advantages: string[];
  nearby: string[];
  reraStatus: string;
  /** yyyy-mm-dd, or ""; only for "applied" */
  reraAppliedOn: string;
  reraNumber: string;
  reraNotApplicableReason: string;
  description: string;
  specifications: string;
  amenities: string[];
  seoTitle: string;
  slug: string;
  seoDescription: string;
};

type ProjectFieldName = keyof ProjectFieldValues;

/** The boxes that hold text. */
type ProjectTextField = {
  [Name in ProjectFieldName]: ProjectFieldValues[Name] extends string ? Name : never;
}[ProjectFieldName];

type ProjectFieldOption = { value: string; label: string };

type ProjectFieldsWords = {
  basics: { title: string; description: string };
  location: { title: string; description: string };
  rera: { title: string; description: string };
  details: { title: string; description: string };
  media: { title: string; description: string };
  seo: { title: string; description: string };
  name: string;
  builder: string;
  builderHint: string;
  /** The first, empty choice of a list that may stay unset. */
  unset: string;
  projectType: string;
  propertyType: string;
  offerType: string;
  plotStatus: string;
  villaType: string;
  projectStatus: string;
  price: string;
  priceType: string;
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
  possession: string;
  contactPhone: string;
  city: string;
  locality: string;
  address: string;
  latitude: string;
  longitude: string;
  advantages: string;
  nearby: string;
  reraStatus: string;
  reraAppliedOn: string;
  /** Said under the date of an application. */
  reraAppliedHint: string;
  reraNumber: string;
  /** Said under the number of a live project that was waiting for it; left out otherwise. */
  reraNumberHint?: string;
  reraReason: string;
  /** Said under the reason: it is shown to the public. */
  reraReasonHint: string;
  description: string;
  specifications: string;
  amenities: string;
  seoTitle: string;
  slug: string;
  /** Said before the slug in the hint: "Page address: /projects/". */
  slugHint: string;
  slugLockedHint: string;
  seoDescription: string;
  /** "(optional)". */
  optional: string;
  tags: TagListWords;
};

type ProjectFieldsProps = {
  values: ProjectFieldValues;
  errors?: Partial<Record<ProjectFieldName, string>>;
  onChange: <Name extends ProjectFieldName>(name: Name, value: ProjectFieldValues[Name]) => void;
  options: {
    builders?: ProjectFieldOption[];
    /** The districts the City box offers (the page gives them; a city saved earlier that is not one is added). */
    cities: ProjectFieldOption[];
    projectTypes: ProjectFieldOption[];
    propertyTypes: ProjectFieldOption[];
    offerTypes: ProjectFieldOption[];
    plotStatuses: ProjectFieldOption[];
    villaTypes: ProjectFieldOption[];
    priceTypes: ProjectFieldOption[];
    statuses: ProjectFieldOption[];
    reraStatuses: ProjectFieldOption[];
  };
  /** Which boxes apply to the kind of project chosen (the page works it out; the form hides the rest). */
  applies: {
    offerType: boolean;
    plotStatus: boolean;
    villaType: boolean;
    bedrooms: boolean;
    area: boolean;
    possession: boolean;
    /** The security deposit and maintenance boxes: a project for rent only (ADR-214). */
    rentAmounts: boolean;
    /** The towers and floors boxes: an apartment, a flat or an office (ADR-233). Left out = not shown. */
    towersAndFloors?: boolean;
  };
  amenitySuggestions?: readonly string[];
  slugLocked?: boolean;
  media?: ReactNode;
  /** The extra boxes the super admin added (ADR-168); drawn at the end of the Details section. */
  extras?: ReactNode;
  placePicker?: PlacePickerComponent;
  disabled?: boolean;
  words: ProjectFieldsWords;
  className?: string;
};

/** The bedroom counts offered; a project that has another count keeps it and shows it too. */
const BHK_CHOICES = [1, 2, 3, 4, 5];

const LIMITS = {
  name: 140,
  city: 80,
  locality: 80,
  address: 300,
  rera: 60,
  reraReason: 300,
  text: 5000,
  seoTitle: 120,
  seoDescription: 300,
  slug: 80,
  phone: 20,
  tags: { advantages: 20, nearby: 20, amenities: 30 },
};

function ProjectFields({
  values,
  errors = {},
  onChange,
  options,
  applies,
  amenitySuggestions = [],
  slugLocked = false,
  media,
  extras,
  placePicker: PlacePicker,
  disabled = false,
  words,
  className,
}: ProjectFieldsProps) {
  const problem = (name: ProjectFieldName) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  const text = (name: ProjectTextField) => ({
    value: values[name],
    disabled,
    onChange: (event: { target: { value: string } }) => onChange(name, event.target.value),
  });
  const optional = { optionalLabel: words.optional };
  const choices = (list: ProjectFieldOption[]) => (
    <>
      <option value="">{words.unset}</option>
      {list.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </>
  );
  // A project saved before the list existed may hold a city that is not a district: it stays offered, so editing the
  // project does not blank the box.
  const cityChoices =
    values.city !== "" && !options.cities.some((city) => city.value === values.city)
      ? [{ value: values.city, label: values.city }, ...options.cities]
      : options.cities;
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

  return (
    <div data-slot="project-fields" className={cn("flex flex-col gap-6", className)}>
      <FormSection id="basics" title={words.basics.title} description={words.basics.description}>
        <div className="grid gap-5 md:grid-cols-2">
          <FormField label={words.name} required className="md:col-span-2" {...problem("name")}>
            <Input {...text("name")} maxLength={LIMITS.name} autoComplete="off" />
          </FormField>
          {options.builders ? (
            <FormField
              label={words.builder}
              required
              hint={words.builderHint}
              className="md:col-span-2"
              {...problem("builderId")}
            >
              <Select {...text("builderId")}>
                <option value="">{words.unset}</option>
                {options.builders.map((builder) => (
                  <option key={builder.value} value={builder.value}>
                    {builder.label}
                  </option>
                ))}
              </Select>
            </FormField>
          ) : null}
          <FormField label={words.projectType} required {...problem("projectType")}>
            <Select {...text("projectType")}>{choices(options.projectTypes)}</Select>
          </FormField>
          <FormField label={words.propertyType} required {...problem("propertyType")}>
            <Select {...text("propertyType")}>{choices(options.propertyTypes)}</Select>
          </FormField>
          {applies.offerType ? (
            <FormField label={words.offerType} required {...problem("offerType")}>
              <Select {...text("offerType")}>{choices(options.offerTypes)}</Select>
            </FormField>
          ) : null}
          {applies.plotStatus ? (
            <FormField label={words.plotStatus} required {...problem("plotStatus")}>
              <Select {...text("plotStatus")}>{choices(options.plotStatuses)}</Select>
            </FormField>
          ) : null}
          {applies.villaType ? (
            <FormField label={words.villaType} required {...problem("villaType")}>
              <Select {...text("villaType")}>{choices(options.villaTypes)}</Select>
            </FormField>
          ) : null}
          <FormField label={words.projectStatus} required {...problem("projectStatus")}>
            <Select {...text("projectStatus")}>{choices(options.statuses)}</Select>
          </FormField>
          {applies.possession ? (
            <FormField label={words.possession} required {...problem("possessionDate")}>
              <Input {...text("possessionDate")} type="month" autoComplete="off" />
            </FormField>
          ) : null}
          <FormField label={words.price} required {...problem("price")}>
            <Input {...text("price")} inputMode="numeric" autoComplete="off" />
          </FormField>
          <FormField label={words.priceType} required {...problem("priceType")}>
            <Select {...text("priceType")}>{choices(options.priceTypes)}</Select>
          </FormField>
          {applies.rentAmounts ? (
            <>
              <FormField
                label={words.securityDeposit}
                hint={words.securityDepositHint}
                {...optional}
                {...problem("securityDeposit")}
              >
                <Input {...text("securityDeposit")} inputMode="numeric" autoComplete="off" />
              </FormField>
              <FormField
                label={words.maintenancePerMonth}
                hint={words.maintenancePerMonthHint}
                {...optional}
                {...problem("maintenancePerMonth")}
              >
                <Input {...text("maintenancePerMonth")} inputMode="numeric" autoComplete="off" />
              </FormField>
            </>
          ) : null}
          {applies.area ? (
            <>
              <FormField label={words.areaMin} required {...problem("areaMinSqft")}>
                <Input {...text("areaMinSqft")} inputMode="decimal" autoComplete="off" />
              </FormField>
              <FormField label={words.areaMax} required {...problem("areaMaxSqft")}>
                <Input {...text("areaMaxSqft")} inputMode="decimal" autoComplete="off" />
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
                <Input {...text("towerCount")} inputMode="numeric" autoComplete="off" />
              </FormField>
              <FormField
                label={words.floorCount}
                hint={words.floorCountHint}
                {...optional}
                {...problem("floorCount")}
              >
                <Input {...text("floorCount")} inputMode="numeric" autoComplete="off" />
              </FormField>
            </>
          ) : null}
          <FormField label={words.landArea} {...optional} {...problem("landAreaAcres")}>
            <Input {...text("landAreaAcres")} inputMode="decimal" autoComplete="off" />
          </FormField>
          <FormField label={words.contactPhone} {...optional} {...problem("contactPhone")}>
            <Input
              {...text("contactPhone")}
              type="tel"
              inputMode="tel"
              maxLength={LIMITS.phone}
              autoComplete="off"
            />
          </FormField>
        </div>
      </FormSection>

      <FormSection
        id="location"
        title={words.location.title}
        description={words.location.description}
      >
        <div className="grid gap-5 md:grid-cols-2">
          <FormField label={words.city} required {...problem("city")}>
            <Select {...text("city")}>{choices(cityChoices)}</Select>
          </FormField>
          <FormField label={words.locality} required {...problem("locality")}>
            <Input {...text("locality")} maxLength={LIMITS.locality} autoComplete="off" />
          </FormField>
          <FormField label={words.address} {...optional} {...problem("address")}>
            <Input {...text("address")} maxLength={LIMITS.address} autoComplete="off" />
          </FormField>
          {PlacePicker ? (
            <div className="md:col-span-2">
              <PlacePicker
                id="project-place"
                disabled={disabled}
                onPick={(pick) => {
                  onChange("latitude", formatCoordinate(pick.lat));
                  onChange("longitude", formatCoordinate(pick.lng));
                  // The full address is saved with the project, so it is there again after a reload. The city is
                  // never taken from the map: it is a district, chosen from the list above.
                  if (pick.address) onChange("address", pick.address.slice(0, LIMITS.address));
                }}
              />
            </div>
          ) : null}
          <FormField label={words.latitude} {...optional} {...problem("latitude")}>
            <Input {...text("latitude")} inputMode="decimal" autoComplete="off" />
          </FormField>
          <FormField label={words.longitude} {...optional} {...problem("longitude")}>
            <Input {...text("longitude")} inputMode="decimal" autoComplete="off" />
          </FormField>
          <TagListField
            label={words.advantages}
            tags={values.advantages}
            onChange={(tags) => onChange("advantages", tags)}
            max={LIMITS.tags.advantages}
            disabled={disabled}
            words={words.tags}
            className="md:col-span-2"
            {...problem("advantages")}
          />
          <TagListField
            label={words.nearby}
            tags={values.nearby}
            onChange={(tags) => onChange("nearby", tags)}
            max={LIMITS.tags.nearby}
            disabled={disabled}
            words={words.tags}
            className="md:col-span-2"
            {...problem("nearby")}
          />
        </div>
      </FormSection>

      <FormSection id="rera" title={words.rera.title} description={words.rera.description}>
        <div className="flex flex-col gap-5">
          <FormField
            label={words.reraStatus}
            required
            className="max-w-105"
            {...problem("reraStatus")}
          >
            <Select {...text("reraStatus")}>
              {options.reraStatuses.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </FormField>
          {values.reraStatus === "registered" ? (
            <FormField
              label={words.reraNumber}
              required
              className="max-w-105"
              {...(words.reraNumberHint ? { hint: words.reraNumberHint } : {})}
              {...problem("reraNumber")}
            >
              <Input {...text("reraNumber")} maxLength={LIMITS.rera} autoComplete="off" />
            </FormField>
          ) : values.reraStatus === "applied" ? (
            <FormField
              label={words.reraAppliedOn}
              hint={words.reraAppliedHint}
              className="max-w-105"
              {...optional}
              {...problem("reraAppliedOn")}
            >
              <Input {...text("reraAppliedOn")} type="date" autoComplete="off" />
            </FormField>
          ) : (
            <FormField
              label={words.reraReason}
              required
              hint={words.reraReasonHint}
              {...problem("reraNotApplicableReason")}
            >
              <Textarea
                {...text("reraNotApplicableReason")}
                maxLength={LIMITS.reraReason}
                rows={3}
              />
            </FormField>
          )}
        </div>
      </FormSection>

      <FormSection id="details" title={words.details.title} description={words.details.description}>
        <div className="flex flex-col gap-5">
          <FormField label={words.description} {...optional} {...problem("description")}>
            <Textarea {...text("description")} maxLength={LIMITS.text} rows={6} />
          </FormField>
          <FormField label={words.specifications} {...optional} {...problem("specifications")}>
            <Textarea {...text("specifications")} maxLength={LIMITS.text} rows={4} />
          </FormField>
          <TagListField
            label={words.amenities}
            tags={values.amenities}
            onChange={(tags) => onChange("amenities", tags)}
            max={LIMITS.tags.amenities}
            suggestions={amenitySuggestions}
            disabled={disabled}
            words={words.tags}
            {...problem("amenities")}
          />
          {extras}
        </div>
      </FormSection>

      {media ? (
        <FormSection id="media" title={words.media.title} description={words.media.description}>
          {media}
        </FormSection>
      ) : null}

      <FormSection id="seo" title={words.seo.title} description={words.seo.description}>
        <div className="grid gap-5 md:grid-cols-2">
          <FormField
            label={words.seoTitle}
            className="md:col-span-2"
            {...optional}
            {...problem("seoTitle")}
          >
            <Input {...text("seoTitle")} maxLength={LIMITS.seoTitle} autoComplete="off" />
          </FormField>
          <FormField
            label={words.slug}
            required
            hint={slugLocked ? words.slugLockedHint : `${words.slugHint}${values.slug}`}
            className="md:col-span-2"
            {...problem("slug")}
          >
            <Input
              {...text("slug")}
              readOnly={slugLocked}
              disabled={disabled || slugLocked}
              maxLength={LIMITS.slug}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </FormField>
          <FormField
            label={words.seoDescription}
            className="md:col-span-2"
            {...optional}
            {...problem("seoDescription")}
          >
            <Textarea {...text("seoDescription")} maxLength={LIMITS.seoDescription} rows={3} />
          </FormField>
        </div>
      </FormSection>
    </div>
  );
}

export { ProjectFields };
export type {
  ProjectFieldName,
  ProjectFieldOption,
  ProjectFieldsProps,
  ProjectFieldsWords,
  ProjectFieldValues,
  ProjectTextField,
};
