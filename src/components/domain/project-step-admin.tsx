/**
 * ProjectStepAdmin: the extra step only an admin sees, "Admin".
 * Purpose: the boxes a builder never sees: the builder the project belongs to, the enquiry form, the price trends
 *   chart, and the page title, page address (slug) and meta description (builder posting plan section 3 and decision 8,
 *   ADR-254). A builder's slug and page title are made from the name and city. Owner: design system. It holds no
 *   state: the page keeps the values and gives the two boxes that are their own parts.
 * Props: values, errors, onChange, disabled (as ProjectStepBaseProps), builders ({ value, label }[]), slugLocked (the
 *   page address cannot change once the project is approved), enquiryForm (the box that picks the enquiry form, a node
 *   the page gives; left out, not shown), priceTrends (the price trends editor, a node the page gives; left out, not
 *   shown), words, className.
 * Responsive: one column on phones, two from 768 px; the price trends sit under the other boxes.
 * Accessibility: every box has a visible label tied to it; hints and errors are read with the box; the locked page
 *   address is read-only and says why.
 * States: a new project (builder not chosen), filled, page address locked, with errors, saving (all off).
 * Dependencies: ProjectStepFrame, FormField, Input, Select, Textarea.
 * Tests: project-steps.test.tsx; Design Lab "Builder admin" (builder posting plan, PR 4).
 * UX reference: admin-project-form screen (Basics builder box, Enquiry form, SEO section, price trends).
 */
import type { ReactNode } from "react";
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { FormField } from "@/components/patterns/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type ProjectStepAdminProps = ProjectStepBaseProps & {
  builders: { value: string; label: string }[];
  slugLocked?: boolean;
  enquiryForm?: ReactNode;
  priceTrends?: ReactNode;
  words: {
    title: string;
    intro: string;
    builder: string;
    builderHint: string;
    unset: string;
    seoTitle: string;
    slug: string;
    /** Said before the slug in the hint: "Page address: /projects/". */
    slugHint: string;
    slugLockedHint: string;
    seoDescription: string;
    /** "(optional)". */
    optional: string;
  };
  className?: string;
};

const LIMITS = { seoTitle: 120, seoDescription: 300, slug: 80 };

function ProjectStepAdmin({
  values,
  errors = {},
  onChange,
  disabled = false,
  builders,
  slugLocked = false,
  enquiryForm,
  priceTrends,
  words,
  className,
}: ProjectStepAdminProps) {
  const problem = (name: keyof typeof errors) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  const optional = { optionalLabel: words.optional };
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      <div className="grid gap-5 md:grid-cols-2">
        <FormField
          label={words.builder}
          required
          hint={words.builderHint}
          className="md:col-span-2"
          {...problem("builderId")}
        >
          <Select
            value={values.builderId}
            disabled={disabled}
            onChange={(event) => onChange("builderId", event.target.value)}
          >
            <option value="">{words.unset}</option>
            {builders.map((builder) => (
              <option key={builder.value} value={builder.value}>
                {builder.label}
              </option>
            ))}
          </Select>
        </FormField>
        {enquiryForm ? <div className="md:col-span-2">{enquiryForm}</div> : null}
        <FormField
          label={words.seoTitle}
          className="md:col-span-2"
          {...optional}
          {...problem("seoTitle")}
        >
          <Input
            value={values.seoTitle}
            disabled={disabled}
            maxLength={LIMITS.seoTitle}
            autoComplete="off"
            onChange={(event) => onChange("seoTitle", event.target.value)}
          />
        </FormField>
        <FormField
          label={words.slug}
          required
          hint={slugLocked ? words.slugLockedHint : `${words.slugHint}${values.slug}`}
          className="md:col-span-2"
          {...problem("slug")}
        >
          <Input
            value={values.slug}
            readOnly={slugLocked}
            disabled={disabled || slugLocked}
            maxLength={LIMITS.slug}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(event) => onChange("slug", event.target.value)}
          />
        </FormField>
        <FormField
          label={words.seoDescription}
          className="md:col-span-2"
          {...optional}
          {...problem("seoDescription")}
        >
          <Textarea
            value={values.seoDescription}
            disabled={disabled}
            maxLength={LIMITS.seoDescription}
            rows={3}
            onChange={(event) => onChange("seoDescription", event.target.value)}
          />
        </FormField>
        {priceTrends ? <div className="md:col-span-2">{priceTrends}</div> : null}
      </div>
    </ProjectStepFrame>
  );
}

export { ProjectStepAdmin };
export type { ProjectStepAdminProps };
