/**
 * ProjectStepStatus: step 4 of the builder's project flow, "Status and RERA".
 * Purpose: where the building work stands (new launch, under construction, ready), the possession month while it is
 *   still to be built, and the RERA registration with its three states: registered (the number), applied (the number is
 *   not yet issued: the day applied, optional) and not applicable (why, shown to the public) (builder posting plan
 *   section 3, ADR-253, ADR-254). Owner: design system. It holds no state: the page keeps the values.
 * Props: values, errors, onChange, disabled (as ProjectStepBaseProps), options ({ statuses, reraStatuses }, each
 *   { value, label, hint? }[]), applies ({ possession }), reraNumberHint (said under the number of a live project that
 *   was waiting for it; left out otherwise), words, className.
 * Responsive: the cards sit two across from 768 px and one under the other below that; the boxes under them are at most
 *   420 px wide.
 * Accessibility: the status and the RERA state are fieldsets with native radio buttons (ChoiceCards); the note under
 *   "applied" is a polite status; every box has a visible label, hint and error tied to it.
 * States: each building status; RERA registered, applied (with its note) and not applicable; with errors; saving (off).
 * Dependencies: ProjectStepFrame, ChoiceCards, FormField, Alert, Input, Textarea.
 * Tests: project-steps.test.tsx; Design Lab "Builder" (builder posting plan, PR 4).
 * UX reference: builder-project-form screen (Basics status and possession, RERA section).
 */
import { ChoiceCards } from "@/components/domain/choice-cards";
import type { ProjectStepOption } from "@/components/domain/project-step-type";
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type ProjectStepStatusProps = ProjectStepBaseProps & {
  options: { statuses: ProjectStepOption[]; reraStatuses: ProjectStepOption[] };
  applies: { possession: boolean };
  reraNumberHint?: string;
  words: {
    title: string;
    intro: string;
    projectStatus: string;
    possession: string;
    reraStatus: string;
    reraNumber: string;
    reraAppliedOn: string;
    reraAppliedHint: string;
    /** The note under "applied": what buyers see and that the team checks the number later. */
    reraAppliedNote: { title: string; text: string };
    reraReason: string;
    reraReasonHint: string;
    /** "(optional)". */
    optional: string;
  };
  className?: string;
};

const LIMITS = { rera: 60, reraReason: 300 };

function ProjectStepStatus({
  values,
  errors = {},
  onChange,
  disabled = false,
  options,
  applies,
  reraNumberHint,
  words,
  className,
}: ProjectStepStatusProps) {
  const problem = (name: keyof typeof errors) => {
    const message = errors[name];
    return message ? { error: message } : {};
  };
  return (
    <ProjectStepFrame title={words.title} intro={words.intro} className={cn(className)}>
      <ChoiceCards
        legend={words.projectStatus}
        name="project-status"
        options={options.statuses}
        value={values.projectStatus || null}
        onChange={(value) => onChange("projectStatus", value)}
        error={errors.projectStatus}
        disabled={disabled}
      />
      {applies.possession ? (
        <FormField
          label={words.possession}
          required
          className="max-w-105"
          {...problem("possessionDate")}
        >
          <Input
            type="month"
            value={values.possessionDate}
            disabled={disabled}
            autoComplete="off"
            onChange={(event) => onChange("possessionDate", event.target.value)}
          />
        </FormField>
      ) : null}
      <ChoiceCards
        legend={words.reraStatus}
        name="rera-status"
        options={options.reraStatuses}
        value={values.reraStatus || null}
        onChange={(value) => onChange("reraStatus", value)}
        error={errors.reraStatus}
        disabled={disabled}
      />
      {values.reraStatus === "registered" ? (
        <FormField
          label={words.reraNumber}
          required
          className="max-w-105"
          {...(reraNumberHint ? { hint: reraNumberHint } : {})}
          {...problem("reraNumber")}
        >
          <Input
            value={values.reraNumber}
            disabled={disabled}
            maxLength={LIMITS.rera}
            autoComplete="off"
            onChange={(event) => onChange("reraNumber", event.target.value)}
          />
        </FormField>
      ) : values.reraStatus === "applied" ? (
        <>
          <FormField
            label={words.reraAppliedOn}
            hint={words.reraAppliedHint}
            className="max-w-105"
            optionalLabel={words.optional}
            {...problem("reraAppliedOn")}
          >
            <Input
              type="date"
              value={values.reraAppliedOn}
              disabled={disabled}
              autoComplete="off"
              onChange={(event) => onChange("reraAppliedOn", event.target.value)}
            />
          </FormField>
          <Alert tone="info" title={words.reraAppliedNote.title}>
            {words.reraAppliedNote.text}
          </Alert>
        </>
      ) : values.reraStatus === "not_applicable" ? (
        <FormField
          label={words.reraReason}
          required
          hint={words.reraReasonHint}
          {...problem("reraNotApplicableReason")}
        >
          <Textarea
            value={values.reraNotApplicableReason}
            disabled={disabled}
            maxLength={LIMITS.reraReason}
            rows={3}
            onChange={(event) => onChange("reraNotApplicableReason", event.target.value)}
          />
        </FormField>
      ) : null}
    </ProjectStepFrame>
  );
}

export { ProjectStepStatus };
export type { ProjectStepStatusProps };
