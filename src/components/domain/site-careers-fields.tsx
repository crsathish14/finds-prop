"use client";

/**
 * SiteCareersFields: the boxes of the admin's Careers page content: the banner (words and picture), "How we work",
 * the open jobs heading, "How to apply" and the search result words.
 * Purpose: what the super admin types to change every sentence of the public Careers page (WEB-BL-022, ADR-273). Owner:
 *   design system. It holds no state: the page keeps the values, the errors and the picture's progress. Its words come
 *   from the message catalogue (`admin.siteContent.careers`). An empty box is left out of the public page; the headline
 *   is needed; a picture needs its description.
 * Props: values (every box; the points and steps are rows with an id the page keeps), errors ({ fields, points, steps }:
 *   the message of each box with a problem; the lists by row id), onChange (the new values), limits (the longest each
 *   box may be, and how many points and steps), picture ({ state, error, onFile, onRemove, inputRef }), emphasisMissing
 *   (the words to colour are typed but not in the headline), pictureNote (what sits under the picture box), disabled (while saving), className.
 * Responsive: the sections are cards stacked one above the other; the heading boxes and the two search boxes sit
 *   side by side from 768 px.
 * Accessibility: every box has a visible label tied to it; hints and errors are read with the box; an error also shows
 *   an icon; each switch is named by its label and says on or off by its state, not by colour alone. The lists are named
 *   groups (CareersItemsField).
 * States: filled, empty (every optional box), with errors, a picture or none, uploading, sections on or off, lists empty
 *   or full, saving (all disabled).
 * Dependencies: FormSection, FormField, CareersItemsField, CareersPictureField, Input, Textarea, Switch, Label, cn. Tests:
 *   site-careers-parts.test.tsx; Design Lab "Careers" (WEB-BL-022).
 * UX reference: none drawn; follows the Hero and Homepage pages of Site content (admin-cms screen).
 */
import { useTranslations } from "next-intl";
import { useId, type ReactNode, type RefObject } from "react";
import {
  CareersItemsField,
  type CareersItemRow,
  type CareersItemRowErrors,
} from "@/components/domain/careers-items-field";
import { CareersPictureField } from "@/components/domain/careers-picture-field";
import { FormField } from "@/components/patterns/form-field";
import { FormSection } from "@/components/patterns/form-section";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type SiteCareersValues = {
  eyebrow: string;
  headline: string;
  emphasis: string;
  text: string;
  buttonLabel: string;
  imageUrl: string;
  imageAlt: string;
  showHowWeWork: boolean;
  howWeWorkHeading: string;
  points: CareersItemRow[];
  openJobsHeading: string;
  showHowToApply: boolean;
  howToApplyHeading: string;
  steps: CareersItemRow[];
  metaTitle: string;
  metaDescription: string;
};

type SiteCareersField =
  | "eyebrow"
  | "headline"
  | "emphasis"
  | "text"
  | "buttonLabel"
  | "imageAlt"
  | "imageUrl"
  | "howWeWorkHeading"
  | "openJobsHeading"
  | "howToApplyHeading"
  | "metaTitle"
  | "metaDescription";

type SiteCareersErrors = {
  fields?: Partial<Record<SiteCareersField, string>>;
  points?: Record<string, CareersItemRowErrors>;
  steps?: Record<string, CareersItemRowErrors>;
};

type SiteCareersLimits = {
  eyebrow: number;
  headline: number;
  emphasis: number;
  text: number;
  buttonLabel: number;
  imageAlt: number;
  sectionHeading: number;
  itemTitle: number;
  itemText: number;
  points: number;
  steps: number;
  openJobsHeading: number;
  metaTitle: number;
  metaDescription: number;
};

type SiteCareersPicture = {
  state: "idle" | "uploading";
  error?: string | undefined;
  onFile: (file: File) => void;
  onRemove: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
};

type SiteCareersFieldsProps = {
  values: SiteCareersValues;
  errors?: SiteCareersErrors;
  onChange: (values: SiteCareersValues) => void;
  limits: SiteCareersLimits;
  picture: SiteCareersPicture;
  emphasisMissing?: boolean;
  /** What sits under the picture box, such as the "lower the quality to fit?" question. */
  pictureNote?: ReactNode;
  disabled?: boolean;
  className?: string;
};

/** The on or off setting that shows or hides a section. */
function ShowSwitch({
  checked,
  disabled,
  label,
  hint,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  hint: string;
  onChange: (checked: boolean) => void;
}) {
  const base = useId();
  const switchId = `${base}-switch`;
  const hintId = `${base}-hint`;
  return (
    <div className="flex items-center justify-between gap-4">
      <Label htmlFor={switchId} className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <span className="font-bold text-ink">{label}</span>
        <span id={hintId} className="text-small font-normal text-muted">
          {hint}
        </span>
      </Label>
      <Switch
        id={switchId}
        aria-describedby={hintId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}

function SiteCareersFields({
  values,
  errors = {},
  onChange,
  limits,
  picture,
  emphasisMissing = false,
  pictureNote,
  disabled = false,
  className,
}: SiteCareersFieldsProps) {
  const translate = useTranslations("admin.siteContent.careers");
  const frame = useTranslations("admin.siteContent");
  const optional = frame("optional");
  const set = (patch: Partial<SiteCareersValues>) => onChange({ ...values, ...patch });
  const fields = errors.fields ?? {};
  const problem = (name: SiteCareersField) => {
    const message = fields[name];
    return message ? { error: message } : {};
  };
  const listWords = {
    remove: translate("list.remove"),
    drag: translate("list.drag"),
    moveUp: translate("list.moveUp"),
    moveDown: translate("list.moveDown"),
    full: translate("list.full"),
  };
  // Each key is written out whole, so the message check can see that it is used.
  const pointWords = {
    ...listWords,
    row: translate("point.row"),
    titleLabel: translate("point.titleLabel"),
    textLabel: translate("point.textLabel"),
    add: translate("point.add"),
    empty: translate("point.empty"),
  };
  const stepWords = {
    ...listWords,
    row: translate("step.row"),
    titleLabel: translate("step.titleLabel"),
    textLabel: translate("step.textLabel"),
    add: translate("step.add"),
    empty: translate("step.empty"),
  };
  return (
    <div data-slot="site-careers-fields" className={cn("flex min-w-0 flex-col gap-6", className)}>
      <FormSection
        id="careers-banner"
        title={translate("banner.title")}
        description={translate("banner.description")}
      >
        <div className="flex flex-col gap-5">
          <FormField
            label={translate("banner.eyebrow")}
            optionalLabel={optional}
            hint={translate("banner.eyebrowHint")}
            {...problem("eyebrow")}
          >
            <Input
              value={values.eyebrow}
              disabled={disabled}
              maxLength={limits.eyebrow}
              autoComplete="off"
              onChange={(event) => set({ eyebrow: event.target.value })}
            />
          </FormField>
          <FormField label={translate("banner.headline")} required {...problem("headline")}>
            <Input
              value={values.headline}
              disabled={disabled}
              maxLength={limits.headline}
              autoComplete="off"
              onChange={(event) => set({ headline: event.target.value })}
            />
          </FormField>
          <FormField
            label={translate("banner.emphasis")}
            optionalLabel={optional}
            hint={translate("banner.emphasisHint")}
            {...(fields.emphasis
              ? { error: fields.emphasis }
              : emphasisMissing
                ? { error: translate("banner.emphasisMissing") }
                : {})}
          >
            <Input
              value={values.emphasis}
              disabled={disabled}
              maxLength={limits.emphasis}
              autoComplete="off"
              onChange={(event) => set({ emphasis: event.target.value })}
            />
          </FormField>
          <FormField label={translate("banner.text")} optionalLabel={optional} {...problem("text")}>
            <Textarea
              value={values.text}
              disabled={disabled}
              maxLength={limits.text}
              rows={3}
              className="min-h-24"
              counter={`${values.text.length} / ${limits.text}`}
              onChange={(event) => set({ text: event.target.value })}
            />
          </FormField>
          <FormField
            label={translate("banner.buttonLabel")}
            optionalLabel={optional}
            hint={translate("banner.buttonHint")}
            {...problem("buttonLabel")}
          >
            <Input
              value={values.buttonLabel}
              disabled={disabled}
              maxLength={limits.buttonLabel}
              autoComplete="off"
              onChange={(event) => set({ buttonLabel: event.target.value })}
            />
          </FormField>
          <CareersPictureField
            src={values.imageUrl}
            alt={values.imageAlt}
            onAltChange={(imageAlt) => set({ imageAlt })}
            altMax={limits.imageAlt}
            altError={fields.imageAlt}
            state={picture.state}
            error={picture.error ?? fields.imageUrl}
            disabled={disabled}
            onFile={picture.onFile}
            onRemove={picture.onRemove}
            {...(picture.inputRef ? { inputRef: picture.inputRef } : {})}
            words={{
              title: translate("picture.title"),
              hint: translate("picture.hint"),
              choose: translate("picture.choose"),
              replace: translate("picture.replace"),
              remove: translate("picture.remove"),
              uploading: translate("picture.uploading"),
              none: translate("picture.none"),
              previewAlt: translate("picture.previewAlt"),
              altLabel: translate("picture.altLabel"),
              altHint: translate("picture.altHint"),
            }}
          />
          {pictureNote}
        </div>
      </FormSection>
      <FormSection
        id="careers-how-we-work"
        title={translate("howWeWork.title")}
        description={translate("howWeWork.description")}
      >
        <div className="flex flex-col gap-5">
          <ShowSwitch
            checked={values.showHowWeWork}
            disabled={disabled}
            label={translate("howWeWork.show")}
            hint={translate("howWeWork.showHint")}
            onChange={(showHowWeWork) => set({ showHowWeWork })}
          />
          <FormField
            label={translate("sectionHeading")}
            optionalLabel={optional}
            {...problem("howWeWorkHeading")}
          >
            <Input
              value={values.howWeWorkHeading}
              disabled={disabled}
              maxLength={limits.sectionHeading}
              autoComplete="off"
              onChange={(event) => set({ howWeWorkHeading: event.target.value })}
            />
          </FormField>
          <CareersItemsField
            title={translate("howWeWork.points")}
            items={values.points}
            onChange={(points) => set({ points })}
            max={limits.points}
            limits={{ title: limits.itemTitle, text: limits.itemText }}
            errors={errors.points ?? {}}
            disabled={disabled}
            words={pointWords}
          />
        </div>
      </FormSection>
      <FormSection
        id="careers-open-jobs"
        title={translate("openJobs.title")}
        description={translate("openJobs.description")}
      >
        <FormField
          label={translate("sectionHeading")}
          optionalLabel={optional}
          {...problem("openJobsHeading")}
        >
          <Input
            value={values.openJobsHeading}
            disabled={disabled}
            maxLength={limits.openJobsHeading}
            autoComplete="off"
            onChange={(event) => set({ openJobsHeading: event.target.value })}
          />
        </FormField>
      </FormSection>
      <FormSection
        id="careers-how-to-apply"
        title={translate("howToApply.title")}
        description={translate("howToApply.description")}
      >
        <div className="flex flex-col gap-5">
          <ShowSwitch
            checked={values.showHowToApply}
            disabled={disabled}
            label={translate("howToApply.show")}
            hint={translate("howToApply.showHint")}
            onChange={(showHowToApply) => set({ showHowToApply })}
          />
          <FormField
            label={translate("sectionHeading")}
            optionalLabel={optional}
            {...problem("howToApplyHeading")}
          >
            <Input
              value={values.howToApplyHeading}
              disabled={disabled}
              maxLength={limits.sectionHeading}
              autoComplete="off"
              onChange={(event) => set({ howToApplyHeading: event.target.value })}
            />
          </FormField>
          <CareersItemsField
            title={translate("howToApply.steps")}
            items={values.steps}
            onChange={(steps) => set({ steps })}
            max={limits.steps}
            limits={{ title: limits.itemTitle, text: limits.itemText }}
            errors={errors.steps ?? {}}
            disabled={disabled}
            words={stepWords}
          />
        </div>
      </FormSection>
      <FormSection
        id="careers-search"
        title={translate("search.title")}
        description={translate("search.description")}
      >
        <div className="flex flex-col gap-5">
          <FormField
            label={translate("search.metaTitle")}
            optionalLabel={optional}
            {...problem("metaTitle")}
          >
            <Input
              value={values.metaTitle}
              disabled={disabled}
              maxLength={limits.metaTitle}
              autoComplete="off"
              onChange={(event) => set({ metaTitle: event.target.value })}
            />
          </FormField>
          <FormField
            label={translate("search.metaDescription")}
            optionalLabel={optional}
            hint={translate("search.metaDescriptionHint")}
            {...problem("metaDescription")}
          >
            <Textarea
              value={values.metaDescription}
              disabled={disabled}
              maxLength={limits.metaDescription}
              rows={3}
              className="min-h-24"
              counter={`${values.metaDescription.length} / ${limits.metaDescription}`}
              onChange={(event) => set({ metaDescription: event.target.value })}
            />
          </FormField>
        </div>
      </FormSection>
    </div>
  );
}

export { SiteCareersFields };
export type {
  SiteCareersErrors,
  SiteCareersField,
  SiteCareersFieldsProps,
  SiteCareersLimits,
  SiteCareersPicture,
  SiteCareersValues,
};
