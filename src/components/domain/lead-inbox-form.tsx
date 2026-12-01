/**
 * LeadInboxForm: the fields of the admin's Add lead and Edit lead drawer (ADR-229).
 * Purpose: a lead the admin types in from a phone call, WhatsApp, a walk-in or a Meta or Google ad, or a correction
 *   to a lead waiting in the Lead inbox: the project, what they asked for (and the visit date for a site visit),
 *   name, phone, email, message, and where it came from with an optional campaign. Owner: design system. It holds no
 *   state: the page keeps the values and the errors, and sends the form (the drawer's footer button sends it by `id`).
 * Props: id (the form's id, for the drawer's button), values ({ projectId, kind, visitDate, name, phone, email,
 *   message, source, campaign }, all text), errors (a message for a field, already translated), onChange (field,
 *   value), onSubmit (the form was sent: the page stops the browser's own send), disabled (while sending), notice
 *   (something to show above the fields, such as the duplicate warning), visitDateRange ({ min, max } as
 *   yyyy-mm-dd), sourceLocked (an ad lead keeps its platform's source: the box is off), words ({ project, kind,
 *   visitDate, name, phone, phoneHint, email, message, messageHint, source, campaign, campaignHint, optional,
 *   chooseProject, projectOptions, kindOptions, sourceOptions } with options as { value, label }), className.
 * Responsive: one column on a phone; from 768 px the type and visit date, the phone and email, and the source and
 *   campaign sit two to a line.
 * Accessibility: every box has its label; the required ones are marked; the hints under the message and the
 *   campaign are tied to their boxes, so a screen reader hears that the builder sees the message and that only
 *   admins see the source; an error is a message tied to its box, with an icon, never colour alone; the phone opens
 *   the phone keyboard.
 * States: empty, filled, a site visit (with the date), with errors, with a notice, an ad lead (source off), sending
 *   (every box off).
 * Dependencies: FormField, Input, Select, Textarea. Tests: lead-inbox-parts.test.tsx; Design Lab "Admin"
 *   (ADR-229).
 * UX reference: none drawn; built from the admin-units drawer (UnitForm) and approved in its pull request.
 */
import type { FormEvent, ReactNode } from "react";
import { FormField } from "@/components/patterns/form-field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type LeadInboxFormField =
  | "projectId"
  | "kind"
  | "visitDate"
  | "name"
  | "phone"
  | "email"
  | "message"
  | "source"
  | "campaign";

type LeadInboxFormValues = Record<LeadInboxFormField, string>;

type LeadInboxFormOption = { value: string; label: string };

type LeadInboxFormWords = {
  project: string;
  kind: string;
  visitDate: string;
  name: string;
  phone: string;
  phoneHint: string;
  email: string;
  message: string;
  messageHint: string;
  source: string;
  campaign: string;
  campaignHint: string;
  /** "(optional)". */
  optional: string;
  /** The row that means no project is chosen yet, such as "Choose a project". */
  chooseProject: string;
  projectOptions: LeadInboxFormOption[];
  kindOptions: LeadInboxFormOption[];
  sourceOptions: LeadInboxFormOption[];
};

type LeadInboxFormProps = {
  id: string;
  values: LeadInboxFormValues;
  errors?: Partial<Record<LeadInboxFormField, string>>;
  onChange: (field: LeadInboxFormField, value: string) => void;
  onSubmit: () => void;
  disabled?: boolean;
  notice?: ReactNode;
  visitDateRange?: { min: string; max: string };
  sourceLocked?: boolean;
  words: LeadInboxFormWords;
  className?: string;
};

/** The longest values the database keeps (ADR-229). */
const LIMITS = { name: 80, phone: 20, email: 254, message: 1000, campaign: 120 } as const;

function LeadInboxForm({
  id,
  values,
  errors = {},
  onChange,
  onSubmit,
  disabled = false,
  notice,
  visitDateRange,
  sourceLocked = false,
  words,
  className,
}: LeadInboxFormProps) {
  const text = (field: LeadInboxFormField) => ({
    value: values[field],
    disabled,
    onChange: (event: { target: { value: string } }) => onChange(field, event.target.value),
  });
  const error = (field: LeadInboxFormField) => (errors[field] ? { error: errors[field] } : {});
  const optional = { optionalLabel: words.optional };
  const siteVisit = values.kind === "site_visit";
  return (
    <form
      id={id}
      noValidate
      data-slot="lead-inbox-form"
      className={cn("flex flex-col gap-5", className)}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {notice}
      <FormField label={words.project} {...optional} {...error("projectId")}>
        <Select {...text("projectId")} invalid={Boolean(errors.projectId)}>
          <option value="">{words.chooseProject}</option>
          {words.projectOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FormField>
      <div className="grid gap-5 md:grid-cols-2">
        <FormField label={words.kind} required {...error("kind")}>
          <Select {...text("kind")} invalid={Boolean(errors.kind)}>
            {words.kindOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>
        {siteVisit ? (
          <FormField label={words.visitDate} {...optional} {...error("visitDate")}>
            <Input
              {...text("visitDate")}
              type="date"
              {...(visitDateRange ? { min: visitDateRange.min, max: visitDateRange.max } : {})}
            />
          </FormField>
        ) : null}
      </div>
      <FormField label={words.name} required {...error("name")}>
        <Input {...text("name")} maxLength={LIMITS.name} autoComplete="off" />
      </FormField>
      <div className="grid gap-5 md:grid-cols-2">
        <FormField label={words.phone} required hint={words.phoneHint} {...error("phone")}>
          <Input
            {...text("phone")}
            type="tel"
            inputMode="tel"
            maxLength={LIMITS.phone}
            autoComplete="off"
          />
        </FormField>
        <FormField label={words.email} {...optional} {...error("email")}>
          <Input {...text("email")} type="email" maxLength={LIMITS.email} autoComplete="off" />
        </FormField>
      </div>
      <FormField label={words.message} {...optional} hint={words.messageHint} {...error("message")}>
        <Textarea {...text("message")} rows={4} maxLength={LIMITS.message} />
      </FormField>
      <div className="grid gap-5 md:grid-cols-2">
        <FormField label={words.source} required {...error("source")}>
          <Select
            {...text("source")}
            disabled={disabled || sourceLocked}
            invalid={Boolean(errors.source)}
          >
            {words.sourceOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label={words.campaign}
          {...optional}
          hint={words.campaignHint}
          {...error("campaign")}
        >
          <Input {...text("campaign")} maxLength={LIMITS.campaign} autoComplete="off" />
        </FormField>
      </div>
    </form>
  );
}

export { LeadInboxForm };
export type {
  LeadInboxFormField,
  LeadInboxFormOption,
  LeadInboxFormProps,
  LeadInboxFormValues,
  LeadInboxFormWords,
};
