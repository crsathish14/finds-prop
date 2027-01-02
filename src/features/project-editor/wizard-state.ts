import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { DRAFT_STEPS, type DraftStep } from "./draft-steps";
import { missingExtras, type ExtraBox } from "./extra-fields";
import {
  EMPTY_PROJECT_VALUES,
  projectProblems,
  reconcile,
  valuesOf,
  type ProjectProblem,
} from "./form";
import type { ProjectEditView } from "./view";

/**
 * The stepped flow's pure rules (builder posting plan sections 3 and 9, ADR-256): which step a box sits in, which
 * steps a person sees, where to open a project, what a step sends, and which answers a change would empty. Nothing
 * here reads the page, the clock or the network, so the tests need no browser.
 */

/** Every step in order. The review step saves nothing; the admin step is the team's and sits before it. */
export const WIZARD_STEPS = [...DRAFT_STEPS, "admin", "review"] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/** The steps a person sees: the admin's flow has one more, before the review so "Send for approval" stays last. */
export function stepsOf(admin: boolean): readonly WizardStep[] {
  return admin ? WIZARD_STEPS : WIZARD_STEPS.filter((step) => step !== "admin");
}

/** The step a box is asked on. */
export const STEP_OF_BOX: Readonly<Record<ProjectFieldName, WizardStep>> = {
  projectType: "type",
  propertyType: "type",
  offerType: "type",
  saleType: "type",
  plotStatus: "type",
  villaType: "type",
  name: "place",
  city: "place",
  locality: "place",
  address: "place",
  latitude: "place",
  longitude: "place",
  advantages: "place",
  nearby: "place",
  price: "price",
  priceType: "price",
  securityDeposit: "price",
  maintenancePerMonth: "price",
  areaMinSqft: "price",
  areaMaxSqft: "price",
  bhkOptions: "price",
  landAreaAcres: "price",
  towerCount: "price",
  floorCount: "price",
  projectStatus: "status",
  possessionDate: "status",
  reraStatus: "status",
  reraAppliedOn: "status",
  reraNumber: "status",
  reraNotApplicableReason: "status",
  contactPhone: "media",
  description: "media",
  specifications: "media",
  amenities: "media",
  builderId: "admin",
  seoTitle: "admin",
  slug: "admin",
  seoDescription: "admin",
};

/** The boxes each saved step holds, as the step's save sends them. */
export const BOXES_OF_STEP: Readonly<Record<DraftStep, readonly ProjectFieldName[]>> = {
  type: ["projectType", "propertyType", "offerType", "saleType", "plotStatus", "villaType"],
  place: ["name", "city", "locality", "address", "latitude", "longitude", "advantages", "nearby"],
  price: [
    "price",
    "priceType",
    "securityDeposit",
    "maintenancePerMonth",
    "areaMinSqft",
    "areaMaxSqft",
    "bhkOptions",
    "landAreaAcres",
    "towerCount",
    "floorCount",
  ],
  status: [
    "projectStatus",
    "possessionDate",
    "reraStatus",
    "reraAppliedOn",
    "reraNumber",
    "reraNotApplicableReason",
  ],
  media: ["contactPhone", "description", "specifications", "amenities"],
};

/** The boxes of one step, picked from what the page holds, as the save actions take them. */
export function boxesOfStep(
  step: DraftStep,
  values: ProjectFieldValues,
): Record<string, string | number[] | string[]> {
  return Object.fromEntries(BOXES_OF_STEP[step].map((name) => [name, values[name]]));
}

/** The saved steps a new project cannot reach before its draft exists: only the AI can fill them there (ADR-256). */
export const LATER_STEPS: readonly DraftStep[] = ["price", "status", "media"];

/**
 * True when a step's boxes hold something other than a new project's own starting answers. Used to save only the later
 * steps the AI filled when a new project's draft is made, so a project filled by hand makes no extra calls.
 */
export function stepHasAnswers(step: DraftStep, values: ProjectFieldValues): boolean {
  return BOXES_OF_STEP[step].some(
    (name) => JSON.stringify(values[name]) !== JSON.stringify(EMPTY_PROJECT_VALUES[name]),
  );
}

/** A step key from the address, or null when it is not one the person may open. */
export function parseStep(
  raw: string | null | undefined,
  steps: readonly WizardStep[],
): WizardStep | null {
  return steps.find((step) => step === raw) ?? null;
}

/** The problems of the boxes, for every step or for one. */
export type StepProblems = Partial<Record<ProjectFieldName, ProjectProblem>>;

/** What is missing or wrong in the boxes that sit on one step (the whole form's check, cut to the step). */
export function problemsOfStep(
  step: WizardStep,
  values: ProjectFieldValues,
  options: { needsBuilder: boolean },
): StepProblems {
  const all = projectProblems(values, options);
  return Object.fromEntries(
    (Object.entries(all) as [ProjectFieldName, ProjectProblem][]).filter(
      ([name]) => STEP_OF_BOX[name] === step,
    ),
  );
}

/** The steps that hold at least one of these problems, in step order. */
export function stepsWithProblems(
  problems: StepProblems,
  extraIds: readonly string[],
): WizardStep[] {
  const found = new Set<WizardStep>();
  for (const name of Object.keys(problems) as ProjectFieldName[]) found.add(STEP_OF_BOX[name]);
  if (extraIds.length > 0) found.add("media");
  return WIZARD_STEPS.filter((step) => found.has(step));
}

/**
 * Where a project opens. The address's step wins when the person may open it; otherwise a draft opens on its first
 * step with something missing (or on the review when nothing is), and a project that was sent opens on the first step.
 */
export function openingStep(input: {
  requested: string | null | undefined;
  project: ProjectEditView | null;
  admin: boolean;
  extraBoxes: readonly ExtraBox[];
}): WizardStep {
  const { requested, project, admin, extraBoxes } = input;
  const steps = stepsOf(admin);
  const asked = parseStep(requested, steps);
  if (asked) return asked;
  if (project === null || project.moderation !== "draft") return "type";
  const values = valuesOf(project);
  const lacking = missingExtras(extraBoxes, values.propertyType, project.extraFields);
  const problems = projectProblems(values, { needsBuilder: false });
  const first = stepsWithProblems(problems, lacking).find((step) => step !== "admin");
  return first ?? "review";
}

/** The answers a project starts with: nothing typed, and a residential project is for sale. */
export function startingValues(project: ProjectEditView | null): ProjectFieldValues {
  return project ? valuesOf(project) : EMPTY_PROJECT_VALUES;
}

/** Words for the answers a change would empty (`builderPortal.postProject.typeChange`). */
export type LostBox = "bhk" | "area" | "towers" | "rent" | "priceType" | "status";

/**
 * What changing a step 1 answer would empty (ADR-148, ADR-214, ADR-233, ADR-275). A box counts only when it holds an answer
 * now and is empty after the change; the step 1 boxes themselves are not listed (the person just changed them).
 */
export function lostByChange(
  before: ProjectFieldValues,
  name: "projectType" | "propertyType" | "offerType" | "saleType",
  value: string,
): LostBox[] {
  const after = reconcile({ ...before, [name]: value });
  const lost: LostBox[] = [];
  if (before.bhkOptions.length > 0 && after.bhkOptions.length === 0) lost.push("bhk");
  if (
    (before.areaMinSqft !== "" || before.areaMaxSqft !== "") &&
    after.areaMinSqft === "" &&
    after.areaMaxSqft === ""
  ) {
    lost.push("area");
  }
  if (
    (before.towerCount !== "" || before.floorCount !== "") &&
    after.towerCount === "" &&
    after.floorCount === ""
  ) {
    lost.push("towers");
  }
  if (
    (before.securityDeposit !== "" || before.maintenancePerMonth !== "") &&
    after.securityDeposit === "" &&
    after.maintenancePerMonth === ""
  ) {
    lost.push("rent");
  }
  if (before.priceType !== "" && after.priceType === "") lost.push("priceType");
  if (before.projectStatus !== "" && after.projectStatus === "") lost.push("status");
  return lost;
}
