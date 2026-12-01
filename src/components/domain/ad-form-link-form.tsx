/**
 * AdFormLinkForm: the fields of the admin's "Link a form" and "Edit link" drawer (ADR-229 part B).
 * Purpose: links one Meta or Google lead form to the project it advertises, so every lead from that form arrives in
 *   the Lead inbox with its project already chosen. Owner: design system. It holds no state: the page keeps the values
 *   and the errors, and sends the form (the drawer's footer button sends it by `id`).
 * Props: id (the form's id, for the drawer's button), values ({ platform, formId, projectId, label } as text and
 *   active as a yes or no), errors (a message for a field, already translated), onChange (field, value), onSubmit
 *   (the form was sent), disabled (while sending), words ({ platform, formId, formIdHint, project, chooseProject,
 *   label, labelHint, optional, active, activeHint, platformOptions, projectOptions } with options as
 *   { value, label }), className.
 * Responsive: one column on a phone; from 768 px the platform and form id sit side by side.
 * Accessibility: every box has its label; the required ones are marked; the hints are tied to their boxes; the switch
 *   has a visible label and a hint saying what switching it off does; an error is a message tied to its box, with an
 *   icon, never colour alone.
 * States: empty, filled, with errors, switched off, sending (every box off).
 * Dependencies: FormField, Input, Select, Switch, Label. Tests: ad-form-parts.test.tsx; Design Lab "Admin" (ADR-229).
 * UX reference: none drawn; built from the Lead inbox drawer (LeadInboxForm) and approved in its pull request.
 */
import type { FormEvent } from "react";
import { FormField } from "@/components/patterns/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/cn";

type AdFormLinkField = "platform" | "formId" | "projectId" | "label" | "active";

type AdFormLinkValues = {
  platform: string;
  formId: string;
  projectId: string;
  label: string;
  active: boolean;
};

type AdFormLinkOption = { value: string; label: string };

type AdFormLinkWords = {
  platform: string;
  formId: string;
  formIdHint: string;
  project: string;
  /** The row that means no project is chosen yet. */
  chooseProject: string;
  label: string;
  labelHint: string;
  /** "(optional)". */
  optional: string;
  active: string;
  activeHint: string;
  platformOptions: AdFormLinkOption[];
  projectOptions: AdFormLinkOption[];
};

type AdFormLinkFormProps = {
  id: string;
  values: AdFormLinkValues;
  errors?: Partial<Record<AdFormLinkField, string>>;
  onChange: <Field extends AdFormLinkField>(field: Field, value: AdFormLinkValues[Field]) => void;
  onSubmit: () => void;
  disabled?: boolean;
  words: AdFormLinkWords;
  className?: string;
};

/** The longest values the database keeps (ADR-229). */
const LIMITS = { formId: 200, label: 120 } as const;

function AdFormLinkForm({
  id,
  values,
  errors = {},
  onChange,
  onSubmit,
  disabled = false,
  words,
  className,
}: AdFormLinkFormProps) {
  const error = (field: AdFormLinkField) => (errors[field] ? { error: errors[field] } : {});
  const switchId = `${id}-active`;
  return (
    <form
      id={id}
      noValidate
      data-slot="ad-form-link-form"
      className={cn("flex flex-col gap-5", className)}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="grid gap-5 md:grid-cols-2">
        <FormField label={words.platform} required {...error("platform")}>
          <Select
            value={values.platform}
            disabled={disabled}
            invalid={Boolean(errors.platform)}
            onChange={(event) => onChange("platform", event.target.value)}
          >
            {words.platformOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label={words.formId} required hint={words.formIdHint} {...error("formId")}>
          <Input
            value={values.formId}
            disabled={disabled}
            inputMode="numeric"
            maxLength={LIMITS.formId}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => onChange("formId", event.target.value)}
          />
        </FormField>
      </div>
      <FormField label={words.project} required {...error("projectId")}>
        <Select
          value={values.projectId}
          disabled={disabled}
          invalid={Boolean(errors.projectId)}
          onChange={(event) => onChange("projectId", event.target.value)}
        >
          <option value="">{words.chooseProject}</option>
          {words.projectOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FormField>
      <FormField
        label={words.label}
        optionalLabel={words.optional}
        hint={words.labelHint}
        {...error("label")}
      >
        <Input
          value={values.label}
          disabled={disabled}
          maxLength={LIMITS.label}
          autoComplete="off"
          onChange={(event) => onChange("label", event.target.value)}
        />
      </FormField>
      <div className="flex items-start gap-3">
        <Switch
          id={switchId}
          checked={values.active}
          disabled={disabled}
          onCheckedChange={(active) => onChange("active", active)}
        />
        <div className="flex flex-col gap-1">
          <Label htmlFor={switchId}>{words.active}</Label>
          <p className="text-small text-muted">{words.activeHint}</p>
        </div>
      </div>
    </form>
  );
}

export { AdFormLinkForm };
export type {
  AdFormLinkField,
  AdFormLinkFormProps,
  AdFormLinkOption,
  AdFormLinkValues,
  AdFormLinkWords,
};
