/**
 * ProjectStepMedia: step 5 of the builder's project flow, "Photos and details".
 * Purpose: the pictures, floor plans and brochure (the draft already exists, so nothing is locked), then the contact
 *   phone, the description, the specifications and the amenities (builder posting plan section 3, ADR-254). Photos stay
 *   optional. Owner: design system. It holds no state: the page keeps the values and gives the media box.
 * Props: values, errors, onChange, disabled (as ProjectStepBaseProps), media (what goes under "Pictures and files": a
 *   ProjectMedia the page builds), extras (the extra boxes the super admin added, ADR-168, drawn after the amenities),
 *   amenitySuggestions (phrases offered under Amenities), words, className.
 * Responsive: one column; the two groups are stacked.
 * Accessibility: each group is headed by a level-3 heading under the step's level-2 heading; every box has a visible
 *   label tied to it; the tag list names what it removes.
 * States: empty, filled, with errors, saving (all off).
 * Dependencies: ProjectStepFrame, FormField, TagListField, Heading, Input, Textarea.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-project-form screen (Details and Media sections).
 */
import { useId, type ReactNode } from "react";
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { FormField } from "@/components/patterns/form-field";
import { TagListField, type TagListWords } from "@/components/patterns/tag-list-field";
import { Heading } from "@/components/ui/heading";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type ProjectStepMediaProps = ProjectStepBaseProps & {
  media: ReactNode;
  extras?: ReactNode;
  amenitySuggestions?: readonly string[];
  words: {
    title: string;
    intro: string;
    picturesTitle: string;
    detailsTitle: string;
    contactPhone: string;
    description: string;
    specifications: string;
    amenities: string;
    /** "(optional)". */
    optional: string;
    tags: TagListWords;
  };
  className?: string;
};

const LIMITS = { phone: 20, text: 5000, amenities: 30 };

function ProjectStepMedia({
  values,
  errors = {},
  onChange,
  disabled = false,
  media,
  extras,
  amenitySuggestions = [],
  words,
  className,
}: ProjectStepMediaProps) {
  const problem = (name: keyof typeof errors) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  const optional = { optionalLabel: words.optional };
  const picturesId = useId();
  const detailsId = useId();
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      <section aria-labelledby={picturesId} className="flex flex-col gap-4">
        <Heading as="h3" size="3" id={picturesId} className="text-body font-bold">
          {words.picturesTitle}
        </Heading>
        {media}
      </section>
      <section aria-labelledby={detailsId} className="flex flex-col gap-5">
        <Heading as="h3" size="3" id={detailsId} className="text-body font-bold">
          {words.detailsTitle}
        </Heading>
        <FormField
          label={words.contactPhone}
          className="max-w-105"
          {...optional}
          {...problem("contactPhone")}
        >
          <Input
            type="tel"
            inputMode="tel"
            value={values.contactPhone}
            disabled={disabled}
            maxLength={LIMITS.phone}
            autoComplete="off"
            onChange={(event) => onChange("contactPhone", event.target.value)}
          />
        </FormField>
        <FormField label={words.description} {...optional} {...problem("description")}>
          <Textarea
            value={values.description}
            disabled={disabled}
            maxLength={LIMITS.text}
            rows={6}
            onChange={(event) => onChange("description", event.target.value)}
          />
        </FormField>
        <FormField label={words.specifications} {...optional} {...problem("specifications")}>
          <Textarea
            value={values.specifications}
            disabled={disabled}
            maxLength={LIMITS.text}
            rows={4}
            onChange={(event) => onChange("specifications", event.target.value)}
          />
        </FormField>
        <TagListField
          label={words.amenities}
          tags={values.amenities}
          onChange={(tags) => onChange("amenities", tags)}
          max={LIMITS.amenities}
          suggestions={amenitySuggestions}
          disabled={disabled}
          words={words.tags}
          {...problem("amenities")}
        />
        {extras}
      </section>
    </ProjectStepFrame>
  );
}

export { ProjectStepMedia };
export type { ProjectStepMediaProps };
