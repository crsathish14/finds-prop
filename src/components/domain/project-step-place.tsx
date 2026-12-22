/**
 * ProjectStepPlace: step 2 of the builder's project flow, "Where it is".
 * Purpose: the name, the city and locality, the address and the map pin, with the location advantages and nearby places
 *   (builder posting plan section 3, ADR-254). The draft is made when this step is first saved, because the database
 *   needs the name, the city and the locality. Owner: design system. It holds no state: the page keeps the values.
 * Props: values, errors, onChange, disabled (as ProjectStepBaseProps), options ({ cities }, each { value, label }[]; a
 *   city saved earlier that is not in the list is added, so editing never blanks the box), placePicker (the place
 *   search box, a component the page gives: choosing a place writes the address and the latitude and longitude; left
 *   out, the latitude and longitude are typed in two boxes: ADR-140), words, className.
 * Responsive: one column on phones, two from 768 px.
 * Accessibility: every box has a visible label tied to it; hints and errors are read with the box; the tag lists name
 *   what they remove (TagListField).
 * States: empty, filled, with errors, without the place search box, saving (all off).
 * Dependencies: ProjectStepFrame, FormField, TagListField, Input, Select.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-project-form screen (Basics and Location sections).
 */
import { formatCoordinate, type PlacePickerComponent } from "@/components/domain/place-picker";
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { FormField } from "@/components/patterns/form-field";
import { TagListField, type TagListWords } from "@/components/patterns/tag-list-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";

type ProjectStepPlaceProps = ProjectStepBaseProps & {
  options: { cities: { value: string; label: string }[] };
  placePicker?: PlacePickerComponent;
  words: {
    title: string;
    intro: string;
    name: string;
    nameHint: string;
    city: string;
    locality: string;
    address: string;
    latitude: string;
    longitude: string;
    advantages: string;
    nearby: string;
    /** The first, empty choice of the city list. */
    unset: string;
    /** "(optional)". */
    optional: string;
    tags: TagListWords;
  };
  className?: string;
};

const LIMITS = { name: 140, locality: 80, address: 300, advantages: 20, nearby: 20 };

function ProjectStepPlace({
  values,
  errors = {},
  onChange,
  disabled = false,
  options,
  placePicker: PlacePicker,
  words,
  className,
}: ProjectStepPlaceProps) {
  const problem = (name: keyof typeof errors) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  const cityChoices =
    values.city !== "" && !options.cities.some((city) => city.value === values.city)
      ? [{ value: values.city, label: values.city }, ...options.cities]
      : options.cities;
  const optional = { optionalLabel: words.optional };
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      <div className="grid gap-5 md:grid-cols-2">
        <FormField
          label={words.name}
          required
          hint={words.nameHint}
          className="md:col-span-2"
          {...problem("name")}
        >
          <Input
            value={values.name}
            disabled={disabled}
            maxLength={LIMITS.name}
            autoComplete="off"
            onChange={(event) => onChange("name", event.target.value)}
          />
        </FormField>
        <FormField label={words.city} required {...problem("city")}>
          <Select
            value={values.city}
            disabled={disabled}
            onChange={(event) => onChange("city", event.target.value)}
          >
            <option value="">{words.unset}</option>
            {cityChoices.map((city) => (
              <option key={city.value} value={city.value}>
                {city.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={words.locality} required {...problem("locality")}>
          <Input
            value={values.locality}
            disabled={disabled}
            maxLength={LIMITS.locality}
            autoComplete="off"
            onChange={(event) => onChange("locality", event.target.value)}
          />
        </FormField>
        <FormField
          label={words.address}
          className="md:col-span-2"
          {...optional}
          {...problem("address")}
        >
          <Input
            value={values.address}
            disabled={disabled}
            maxLength={LIMITS.address}
            autoComplete="off"
            onChange={(event) => onChange("address", event.target.value)}
          />
        </FormField>
        {PlacePicker ? (
          <div className="md:col-span-2">
            <PlacePicker
              id="project-step-place"
              disabled={disabled}
              onPick={(pick) => {
                onChange("latitude", formatCoordinate(pick.lat));
                onChange("longitude", formatCoordinate(pick.lng));
                if (pick.address) onChange("address", pick.address.slice(0, LIMITS.address));
              }}
            />
          </div>
        ) : (
          <>
            <FormField label={words.latitude} {...optional} {...problem("latitude")}>
              <Input
                value={values.latitude}
                disabled={disabled}
                inputMode="decimal"
                autoComplete="off"
                onChange={(event) => onChange("latitude", event.target.value)}
              />
            </FormField>
            <FormField label={words.longitude} {...optional} {...problem("longitude")}>
              <Input
                value={values.longitude}
                disabled={disabled}
                inputMode="decimal"
                autoComplete="off"
                onChange={(event) => onChange("longitude", event.target.value)}
              />
            </FormField>
          </>
        )}
        <TagListField
          label={words.advantages}
          tags={values.advantages}
          onChange={(tags) => onChange("advantages", tags)}
          max={LIMITS.advantages}
          disabled={disabled}
          words={words.tags}
          className="md:col-span-2"
          {...problem("advantages")}
        />
        <TagListField
          label={words.nearby}
          tags={values.nearby}
          onChange={(tags) => onChange("nearby", tags)}
          max={LIMITS.nearby}
          disabled={disabled}
          words={words.tags}
          className="md:col-span-2"
          {...problem("nearby")}
        />
      </div>
    </ProjectStepFrame>
  );
}

export { ProjectStepPlace };
export type { ProjectStepPlaceProps };
