"use client";

import { useState, type ReactNode } from "react";
import { ProjectDraftsCard, type ProjectDraftItem } from "@/components/domain/project-drafts-card";
import type {
  ProjectFieldName,
  ProjectFieldValues,
  ProjectFieldsProps,
} from "@/components/domain/project-fields";
import { ProjectStepMedia } from "@/components/domain/project-step-media";
import { ProjectStepPlace } from "@/components/domain/project-step-place";
import { ProjectStepPrice } from "@/components/domain/project-step-price";
import { ProjectStepReview } from "@/components/domain/project-step-review";
import { ProjectStepStatus } from "@/components/domain/project-step-status";
import { ProjectStepType } from "@/components/domain/project-step-type";
import { Alert } from "@/components/patterns/alert";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { appliesOf } from "@/features/project-editor/form";
import { bedroomsApply } from "@/features/project-editor/rules";
import { Specimen, Stage } from "../frame";
import { EMPTY, FILLED, OFFICE_FOR_RENT, PLOTS } from "./admin-project-form-demos";
import { LabPlacePicker } from "./admin-place-picker-demos";
import {
  BuilderWizard,
  SampleProjectMedia,
  useBuilderWords,
  useBuyersSee,
  useProjectValues,
  useStepOptions,
} from "./builder-parts";

const NOTHING = () => undefined;

/** A new draft before anything is chosen. */
const BLANK: ProjectFieldValues = { ...EMPTY, reraStatus: "" };
const APPLIED: ProjectFieldValues = {
  ...FILLED,
  reraStatus: "applied",
  reraNumber: "",
  reraAppliedOn: "2026-11-14",
};
const READY: ProjectFieldValues = { ...FILLED, projectStatus: "ready_to_move", possessionDate: "" };

type Errors = Partial<Record<ProjectFieldName, string>>;

/** A step on its own in a plain stage, for the states that need no frame. */
function Plain({ children }: { children: ReactNode }) {
  return <Stage className="w-full max-w-3xl p-5 md:p-8">{children}</Stage>;
}

function Framed({ children }: { children: ReactNode }) {
  return (
    <Stage tone="canvas" className="w-full p-0">
      {children}
    </Stage>
  );
}

function TypeStep({
  initial,
  errors,
  disabled,
  askFirst = false,
}: {
  initial: ProjectFieldValues;
  errors?: Errors;
  disabled?: boolean;
  askFirst?: boolean;
}) {
  const words = useBuilderWords();
  const { values, onChange } = useProjectValues(initial);
  const options = useStepOptions(values);
  const [pending, setPending] = useState<string | null>(null);
  const change: ProjectFieldsProps["onChange"] = (name, value) => {
    // A change that would clear the BHK options asks first (ADR-148); the page does this, not the step.
    if (
      askFirst &&
      name === "propertyType" &&
      typeof value === "string" &&
      values.bhkOptions.length > 0 &&
      !bedroomsApply(values.projectType, value)
    ) {
      setPending(value);
      return;
    }
    onChange(name, value);
  };
  const applies = appliesOf(values);
  return (
    <>
      <ProjectStepType
        values={values}
        onChange={change}
        options={options.type}
        applies={applies}
        words={words.type}
        {...(errors ? { errors } : {})}
        {...(disabled ? { disabled } : {})}
      />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open) setPending(null);
        }}
        tone="warning"
        title={words.typeChange.title}
        description={words.typeChange.text(words.typeChange.bhk)}
        confirmLabel={words.typeChange.confirm}
        cancelLabel={words.typeChange.cancel}
        onConfirm={() => {
          if (pending !== null) onChange("propertyType", pending);
          setPending(null);
        }}
      />
    </>
  );
}

export function ProjectStepTypeDemo() {
  const words = useBuilderWords();
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Step 1, nothing chosen yet: the cards ask one question at a time"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="type">
            <TypeStep initial={BLANK} />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="An apartment with its BHK options entered: choose Plot and it asks first, then removes them (try it)"
        className="w-full"
      >
        <Plain>
          <TypeStep initial={FILLED} askFirst />
        </Plain>
      </Specimen>
      <Specimen label="A plot: the plot kind is asked" className="w-full">
        <Plain>
          <TypeStep initial={PLOTS} />
        </Plain>
      </Specimen>
      <Specimen label="A commercial office: sale or rent is asked" className="w-full">
        <Plain>
          <TypeStep initial={OFFICE_FOR_RENT} />
        </Plain>
      </Specimen>
      <Specimen
        label="Continue pressed with nothing chosen: each question says what is missing"
        className="w-full"
      >
        <Plain>
          <TypeStep
            initial={BLANK}
            errors={{
              projectType: words.problems.projectType,
              propertyType: words.problems.propertyType,
            }}
          />
        </Plain>
      </Specimen>
      <Specimen label="Saving: every card is off" className="w-full">
        <Plain>
          <TypeStep initial={FILLED} disabled />
        </Plain>
      </Specimen>
    </div>
  );
}

function PlaceStep({
  initial,
  errors,
  disabled,
  picker = true,
}: {
  initial: ProjectFieldValues;
  errors?: Errors;
  disabled?: boolean;
  picker?: boolean;
}) {
  const words = useBuilderWords();
  const { values, onChange } = useProjectValues(initial);
  const options = useStepOptions(values);
  return (
    <ProjectStepPlace
      values={values}
      onChange={onChange}
      options={{ cities: options.cities }}
      words={words.place}
      {...(picker ? { placePicker: LabPlacePicker } : {})}
      {...(errors ? { errors } : {})}
      {...(disabled ? { disabled } : {})}
    />
  );
}

export function ProjectStepPlaceDemo() {
  const words = useBuilderWords();
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Step 2, a new project: the draft is made when Continue is pressed"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="place">
            <PlaceStep initial={BLANK} />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen label="Filled in, with the pin and two lists" className="w-full">
        <Plain>
          <PlaceStep initial={FILLED} />
        </Plain>
      </Specimen>
      <Specimen
        label="The name, city and locality are missing: Continue stays and the step is marked"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="place" errorAt={["place"]}>
            <PlaceStep
              initial={BLANK}
              errors={{
                name: words.problems.name,
                city: words.problems.city,
                locality: words.problems.locality,
              }}
            />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="Two drafts are open already: the new one is refused with its reason (DRAFT_LIMIT)"
        className="w-full"
      >
        <Framed>
          <BuilderWizard
            current="place"
            alert={
              <Alert tone="warning" title={words.draftLimit(2).title}>
                {words.draftLimit(2).text}
              </Alert>
            }
          >
            <PlaceStep initial={FILLED} />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="Without the place search: the latitude and longitude are typed"
        className="w-full"
      >
        <Plain>
          <PlaceStep initial={FILLED} picker={false} />
        </Plain>
      </Specimen>
      <Specimen label="Saving: every box is off" className="w-full">
        <Plain>
          <PlaceStep initial={FILLED} disabled />
        </Plain>
      </Specimen>
    </div>
  );
}

function PriceStep({
  initial,
  errors,
  disabled,
}: {
  initial: ProjectFieldValues;
  errors?: Errors;
  disabled?: boolean;
}) {
  const words = useBuilderWords();
  const { values, onChange } = useProjectValues(initial);
  const options = useStepOptions(values);
  const buyersSee = useBuyersSee(values);
  const applies = appliesOf(values);
  return (
    <ProjectStepPrice
      values={values}
      onChange={onChange}
      options={{ priceTypes: options.priceTypes }}
      applies={applies}
      buyersSee={buyersSee}
      words={words.price}
      {...(errors ? { errors } : {})}
      {...(disabled ? { disabled } : {})}
    />
  );
}

export function ProjectStepPriceDemo() {
  const words = useBuilderWords();
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Step 3, an apartment for sale: the line under the price changes as you type (try it)"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="price">
            <PriceStep initial={FILLED} />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="No price yet: the line asks for one, and the price type says what to choose"
        className="w-full"
      >
        <Plain>
          <PriceStep initial={{ ...FILLED, price: "", priceType: "", bhkOptions: [] }} />
        </Plain>
      </Specimen>
      <Specimen label="A plot: priced per sq ft, with an area range and no BHK" className="w-full">
        <Plain>
          <PriceStep initial={PLOTS} />
        </Plain>
      </Specimen>
      <Specimen
        label="An office for rent: rent price types, the area range, the deposit and maintenance"
        className="w-full"
      >
        <Plain>
          <PriceStep
            initial={{ ...OFFICE_FOR_RENT, securityDeposit: "100000", maintenancePerMonth: "3000" }}
          />
        </Plain>
      </Specimen>
      <Specimen label="With problems" className="w-full">
        <Framed>
          <BuilderWizard current="price" errorAt={["price"]}>
            <PriceStep
              initial={{ ...PLOTS, price: "", priceType: "", areaMinSqft: "", areaMaxSqft: "" }}
              errors={{
                price: words.problems.price,
                priceType: words.problems.priceType,
                areaMinSqft: words.problems.area,
                areaMaxSqft: words.problems.area,
              }}
            />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen label="Saving: every box is off" className="w-full">
        <Plain>
          <PriceStep initial={FILLED} disabled />
        </Plain>
      </Specimen>
    </div>
  );
}

function StatusStep({
  initial,
  errors,
  disabled,
  numberHint = false,
}: {
  initial: ProjectFieldValues;
  errors?: Errors;
  disabled?: boolean;
  numberHint?: boolean;
}) {
  const words = useBuilderWords();
  const { values, onChange } = useProjectValues(initial);
  const options = useStepOptions(values);
  const applies = appliesOf(values);
  return (
    <ProjectStepStatus
      values={values}
      onChange={onChange}
      options={options.status}
      applies={{ possession: applies.possession }}
      words={words.status}
      {...(numberHint ? { reraNumberHint: words.status.reraNumberHint } : {})}
      {...(errors ? { errors } : {})}
      {...(disabled ? { disabled } : {})}
    />
  );
}

export function ProjectStepStatusDemo() {
  const words = useBuilderWords();
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Step 4, under construction with a RERA number (try the RERA cards: each one swaps the box under it)"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="status">
            <StatusStep initial={FILLED} />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="RERA applied, number not yet issued: the day applied is optional, and a note says what buyers see and that the team will check the number"
        className="w-full"
      >
        <Plain>
          <StatusStep initial={APPLIED} />
        </Plain>
      </Specimen>
      <Specimen
        label="RERA not applicable: the reason is asked and is shown to buyers"
        className="w-full"
      >
        <Plain>
          <StatusStep initial={PLOTS} />
        </Plain>
      </Specimen>
      <Specimen label="Ready to move: no possession month" className="w-full">
        <Plain>
          <StatusStep initial={READY} />
        </Plain>
      </Specimen>
      <Specimen
        label="A live project that was waiting for its number: the number's hint says the project stays live"
        className="w-full"
      >
        <Plain>
          <StatusStep initial={FILLED} numberHint />
        </Plain>
      </Specimen>
      <Specimen label="Nothing chosen, with problems" className="w-full">
        <Framed>
          <BuilderWizard current="status" errorAt={["status"]}>
            <StatusStep
              initial={{ ...BLANK, projectStatus: "under_construction", reraStatus: "registered" }}
              errors={{
                possessionDate: words.problems.possession,
                reraNumber: words.problems.reraNumber,
              }}
            />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen label="A number in the wrong shape" className="w-full">
        <Plain>
          <StatusStep
            initial={{ ...FILLED, reraNumber: "TN-1234" }}
            errors={{ reraNumber: words.problems.reraFormat }}
          />
        </Plain>
      </Specimen>
      <Specimen label="Saving: every box is off" className="w-full">
        <Plain>
          <StatusStep initial={APPLIED} disabled />
        </Plain>
      </Specimen>
    </div>
  );
}

function MediaStep({
  initial,
  filled,
  disabled,
}: {
  initial: ProjectFieldValues;
  filled: boolean;
  disabled?: boolean;
}) {
  const words = useBuilderWords();
  const { values, onChange } = useProjectValues(initial);
  return (
    <ProjectStepMedia
      values={values}
      onChange={onChange}
      media={<SampleProjectMedia filled={filled} {...(disabled ? { disabled } : {})} />}
      amenitySuggestions={words.media.suggestions}
      words={words.media}
      {...(disabled ? { disabled } : {})}
    />
  );
}

export function ProjectStepMediaDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Step 5, a saved draft with pictures: nothing is locked, because the draft already exists (add a file, remove one)"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="media">
            <MediaStep initial={FILLED} filled />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen label="Nothing added yet: photos stay optional" className="w-full">
        <Plain>
          <MediaStep initial={{ ...EMPTY, contactPhone: "", description: "" }} filled={false} />
        </Plain>
      </Specimen>
      <Specimen label="Saving: every box is off" className="w-full">
        <Plain>
          <MediaStep initial={FILLED} filled disabled />
        </Plain>
      </Specimen>
    </div>
  );
}

function ReviewStep({
  values,
  problems,
}: {
  values: ProjectFieldValues;
  problems: "none" | "some";
}) {
  const words = useBuilderWords();
  const buyersSee = useBuyersSee(values);
  const { options } = words;
  const row = (id: string, label: string, value: ReactNode) => ({
    id,
    label,
    value,
    editText: words.buttons.edit,
    editFor: label,
    onEdit: NOTHING,
  });
  const list =
    problems === "some"
      ? [
          {
            id: "reraNumber",
            label: words.status.reraNumber,
            message: words.problems.reraNumber,
            fixText: words.buttons.fixThis,
            fixFor: words.status.reraNumber,
            onFix: NOTHING,
          },
          {
            id: "price",
            label: words.price.price,
            message: words.problems.price,
            fixText: words.buttons.fixThis,
            fixFor: words.price.price,
            onFix: NOTHING,
          },
        ]
      : [];
  return (
    <ProjectStepReview
      words={words.review}
      problems={list}
      rows={[
        row(
          "type",
          words.steps.type.label,
          `${options.projectType[values.projectType as "residential"] ?? ""} · ${options.propertyType[values.propertyType] ?? ""}`,
        ),
        row("place", words.steps.place.label, `${values.name}, ${values.locality}, ${values.city}`),
        row("price", words.steps.price.label, problems === "some" ? "" : (buyersSee ?? "")),
        row(
          "status",
          words.steps.status.label,
          `${options.status[values.projectStatus as "new_launch"] ?? ""} · ${options.rera[values.reraStatus as "registered"] ?? ""}`,
        ),
        row("media", words.steps.media.label, values.description),
      ]}
    />
  );
}

export function ProjectStepReviewDemo() {
  const words = useBuilderWords();
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Step 6, everything filled in: the one approval note, and the one copper button"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="review">
            <ReviewStep values={FILLED} problems="none" />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="Two boxes need fixing: each has a Fix this button that opens its step, and the steps are marked"
        className="w-full"
      >
        <Framed>
          <BuilderWizard current="review" errorAt={["price", "status"]}>
            <ReviewStep values={{ ...FILLED, reraNumber: "" }} problems="some" />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen label="Sending failed: the answers stay" className="w-full">
        <Framed>
          <BuilderWizard
            current="review"
            alert={
              <Alert tone="danger" title={words.sendFailed.title}>
                {words.sendFailed.text}
              </Alert>
            }
          >
            <ReviewStep values={FILLED} problems="none" />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen label="Sending: the label holds and clicks are ignored" className="w-full">
        <Framed>
          <BuilderWizard current="review" submitting>
            <ReviewStep values={FILLED} problems="none" />
          </BuilderWizard>
        </Framed>
      </Specimen>
      <Specimen
        label="A very long name and an empty answer: the long one wraps, the empty one shows a dash"
        className="w-full"
      >
        <Plain>
          <ReviewStep
            values={{
              ...FILLED,
              name: "Sri Venkateswara Residency Phase Two with Clubhouse and Covered Parking for Every Flat",
              description: "",
            }}
            problems="none"
          />
        </Plain>
      </Specimen>
    </div>
  );
}

function DraftsDemoCard({
  pending = false,
  one = false,
  limit = false,
}: {
  pending?: boolean;
  one?: boolean;
  limit?: boolean;
}) {
  const words = useBuilderWords();
  const [removed, setRemoved] = useState<string[]>([]);
  const draft = (
    id: string,
    name: string,
    meta: string,
    saved: string,
    days: number,
    soon: boolean,
  ): ProjectDraftItem => ({
    id,
    name,
    meta,
    saved: words.drafts.saved(saved),
    daysLeft: words.drafts.daysLeft(days),
    soon,
    continueHref: `#${id}`,
    continueText: words.drafts.continue,
    continueFor: name,
    deleteText: words.buttons.deleteDraft,
    deleteFor: name,
    onDelete: () => setRemoved((now) => [...now, id]),
    pending: pending && id === "a",
  });
  const all = [
    draft("a", "Kadal Vista", "Residential · Apartment · Navalur, Chennai", "20 Dec", 86, false),
    draft("b", words.drafts.untitled, "Commercial · Office", "2 Oct", 9, true),
  ];
  const items = (one ? all.slice(0, 1) : all).filter((item) => !removed.includes(item.id));
  if (items.length === 0) return null;
  return (
    <ProjectDraftsCard
      heading={words.drafts.heading}
      headingAs="h3"
      intro={words.drafts.intro}
      items={items}
      note={
        limit ? (
          <Alert tone="warning" title={words.draftLimit(2).title}>
            {words.draftLimit(2).text}
          </Alert>
        ) : (
          <p className="text-small text-muted">{words.drafts.limit}</p>
        )
      }
    />
  );
}

export function ProjectDraftsCardDemo() {
  return (
    <div className="flex max-w-2xl flex-col gap-8">
      <Specimen
        label="Two drafts: one with plenty of time, one with few days left (Delete draft removes the row here)"
        className="w-full"
      >
        <Stage tone="canvas" className="w-full">
          <DraftsDemoCard />
        </Stage>
      </Specimen>
      <Specimen label="One draft being deleted: its buttons are off" className="w-full">
        <Stage tone="canvas" className="w-full">
          <DraftsDemoCard one pending />
        </Stage>
      </Specimen>
      <Specimen
        label="The limit is reached: a new project was refused, and the card says why"
        className="w-full"
      >
        <Stage tone="canvas" className="w-full">
          <DraftsDemoCard limit />
        </Stage>
      </Specimen>
    </div>
  );
}
