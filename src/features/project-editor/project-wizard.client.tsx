"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PlacePickerComponent } from "@/components/domain/place-picker";
import { PriceTrendsEditor, type PriceTrendRow } from "@/components/domain/price-trends-editor";
import { ProjectEditingBanner } from "@/components/domain/project-editing-banner";
import { ProjectMedia } from "@/components/domain/project-media";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { ProjectStepAdmin } from "@/components/domain/project-step-admin";
import {
  ProjectStepFrame,
  type ProjectStepBaseProps,
} from "@/components/domain/project-step-frame";
import { ProjectStepMedia } from "@/components/domain/project-step-media";
import { ProjectStepPlace } from "@/components/domain/project-step-place";
import { ProjectStepPrice } from "@/components/domain/project-step-price";
import {
  ProjectStepReview,
  type ProjectProblem as ReviewProblem,
} from "@/components/domain/project-step-review";
import { ProjectStepStatus } from "@/components/domain/project-step-status";
import { ProjectStepType, type ProjectStepOption } from "@/components/domain/project-step-type";
import type { ReviewRow } from "@/components/domain/review-list";
import { WizardFooter } from "@/components/domain/wizard-footer";
import { WizardShell } from "@/components/domain/wizard-shell";
import { Alert } from "@/components/patterns/alert";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { FormField } from "@/components/patterns/form-field";
import type { Step } from "@/components/patterns/stepper";
import { Input } from "@/components/ui/input";
import { Link } from "@/components/ui/link";
import { Select } from "@/components/ui/select";
import { trackAnalyticsEvent } from "@/features/analytics";
import { failureText, fieldErrorText, type Translator } from "@/i18n/failure-text";
import { notify } from "@/lib/notify";
import { publicEnv } from "@/lib/public-env";
import { TAMIL_NADU_DISTRICTS } from "@/lib/tamil-nadu-districts";
import type { ActionResult } from "@/types/action";
import type { AiFillConfig } from "./ai-fill-runner.client";
import { mergeFillIntoDraft } from "./ai-fill-merge";
import { FreshOnReopen } from "./fresh-on-reopen.client";
import { OPEN_DRAFTS_MAX, TREND_MONTHS_MAX } from "./constants";
import {
  boxesFor,
  EXTRA_VALUE_MAX,
  missingExtras,
  type ExtraAnswers,
  type ExtraBox,
} from "./extra-fields";
import {
  appliesOf,
  errorFieldOf,
  hiddenMediaGroups,
  payloadOf,
  projectProblems,
  reconcile,
  trendProblems,
  trendRowsOf,
  trendsToSend,
  type ProjectErrorField,
} from "./form";
import type { MediaStorage } from "./media-storage";
import { ProjectFillPanel } from "./project-fill-panel.client";
import { useProjectMediaState } from "./project-media-state.client";
import type { ProjectDone } from "./project-service";
import { priceTypesFor, propertyTypesFor, statusFitsSaleType } from "./rules";
import type { BuilderOption, FormOption, ProjectEditView } from "./view";
import {
  boxesOfStep,
  LATER_STEPS,
  lostByChange,
  openingStep,
  parseStep,
  problemsOfStep,
  startingValues,
  STEP_OF_BOX,
  stepHasAnswers,
  stepsOf,
  type LostBox,
  type WizardStep,
} from "./wizard-state";
import { useBuyersSee, useWizardWords } from "./wizard-words.client";
import { DRAFT_STEPS, type DraftStep } from "./draft-steps";
import { dropCarry, holdCarry, peekCarry, type WizardCarry } from "./wizard-carry";

type Failure = Extract<ActionResult<unknown>, { ok: false }>;

/** The actions the wizard calls, handed in by the page (a server action cannot be imported by a client file). */
export type WizardActions = {
  /** Starts a draft from steps 1 and 2. */
  create: (input: Record<string, unknown>) => Promise<ActionResult<ProjectDone>>;
  /** Saves one step of a draft. */
  saveStep: (input: Record<string, unknown>) => Promise<ActionResult<ProjectDone>>;
  /** Sends a complete draft for approval. */
  submit: (input: Record<string, unknown>) => Promise<ActionResult<unknown>>;
  /** Saves the Admin step's boxes of a draft (the admin's pages give it; a builder's do not). */
  saveAdmin?: (input: Record<string, unknown>) => Promise<ActionResult<ProjectDone>>;
  /** Saves a project that was sent already: every box at once (a change sends it back for approval). */
  update: (input: Record<string, unknown>) => Promise<ActionResult<ProjectDone>>;
};

export type ProjectWizardProps = {
  /** The project to continue or change; none for a new one. */
  project: ProjectEditView | null;
  /** The step the address asked for; ignored when it is not one the person may open. */
  requestedStep?: string | undefined;
  actions: WizardActions;
  /** Where "Save and exit" and a finished send go. */
  listHref: string;
  /** Where a new project's own address is: the new id is added to the end. */
  editBase: string;
  /** The place search box of the place step; the page gives it, because it is another feature (ADR-140). */
  placePicker?: PlacePickerComponent | undefined;
  /** The extra boxes the super admin added to the form (ADR-168). */
  extraBoxes?: ExtraBox[];
  /** Who is working: a builder on their own project (the default), or the admin on a builder's (the Admin step). */
  scope?: "builder" | "admin";
  /** The builders to choose from (the admin only). */
  builders?: BuilderOption[];
  /** The forms to choose from for the project page (the admin only). */
  forms?: FormOption[];
  /** Boxes the AI filled from the builder's pasted text (new project only): they open filled and marked "Check this". */
  initialValues?: Partial<ProjectFieldValues> | undefined;
  /** The names of the boxes in `initialValues`, so each can be marked until it is checked. */
  checkThis?: readonly ProjectFieldName[] | undefined;
  /**
   * "Fill from text or brochure" on the first step of a draft (FLAG_BUILDER_AI on; the page decides). What it fills goes
   * into the empty boxes only, marked "Check this"; an answer already there is never changed.
   */
  aiFill?: AiFillConfig | undefined;
  /** The media bucket; the tests give their own. */
  storage?: MediaStorage | undefined;
  /** The address of the storage service, for the small pictures; defaults to the project's own. */
  mediaBaseUrl?: string;
};

type Errors = Partial<Record<ProjectErrorField, string>>;

/** A new project's draft, made: where to open it and what its wizard is told (ADR-256). */
type StartedDraft = {
  projectId: string;
  carry: WizardCarry;
  /** A later step's save was refused. */
  refused: boolean;
  /** The step to open: the first one the server refused, otherwise the price step. */
  landing: WizardStep;
};

/** The builder's steps have no admin step; the admin's has one, before the review. */
const BUILDER_STEPS = stepsOf(false);
const ADMIN_STEPS = stepsOf(true);

let trendCounter = 0;
const nextTrendId = () => `trend-${(trendCounter += 1)}`;

/** The step a server complaint about a box belongs to. */
function stepOfField(field: ProjectErrorField): WizardStep {
  if (field in STEP_OF_BOX) return STEP_OF_BOX[field as ProjectFieldName];
  if (field === "formId" || field === "priceTrends") return "admin";
  return "media";
}

/**
 * The builder's project flow (builder posting plan, PR 5, ADR-256): the steps for a new project, a draft and a project
 * that was sent. A new project is held in the browser through steps 1 and 2; Continue on step 2 makes the draft (the
 * database needs the name, the city and the locality), and from then on every Continue saves its step. A project that
 * was sent already holds its changes in the browser and saves once, at the end (a change sends it back for approval).
 * The step is in the address, so Back, refresh and a link all work. Every saved answer is what the server stored: the
 * page keeps nothing the server does not also know, apart from what was typed since the last Continue.
 */
export function ProjectWizard(props: ProjectWizardProps) {
  // A page shown again starts again (ADR-256, Part 5): Next.js keeps a page the person left, state and all.
  return (
    <FreshOnReopen>
      <ProjectWizardSteps {...props} />
    </FreshOnReopen>
  );
}

function ProjectWizardSteps({
  project,
  requestedStep,
  actions,
  listHref,
  editBase,
  placePicker,
  extraBoxes = [],
  scope = "builder",
  builders = [],
  forms = [],
  initialValues,
  checkThis = [],
  aiFill,
  storage,
  mediaBaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL,
}: ProjectWizardProps) {
  const router = useRouter();
  const words = useWizardWords();
  const everything = useTranslations() as unknown as Translator;
  const projectId = project?.id ?? null;
  const draft = project === null || project.moderation === "draft";
  const mode = project === null ? "new" : draft ? "draft" : "edit";
  const admin = scope === "admin";
  const steps = admin ? ADMIN_STEPS : BUILDER_STEPS;

  // What the wizard of a new project handed on when it made this draft (ADR-256); none for any other way in.
  const [carry] = useState<WizardCarry | undefined>(() =>
    projectId === null ? undefined : peekCarry(projectId),
  );
  const [values, setValues] = useState<ProjectFieldValues>(() =>
    reconcile({
      ...startingValues(project),
      ...(project === null ? initialValues : carry?.values),
    }),
  );
  // Boxes the AI filled that the person has not checked yet: a box leaves the list when it is changed, or when its step is passed.
  const [unchecked, setUnchecked] = useState<ProjectFieldName[]>(() =>
    project === null ? [...checkThis] : [...(carry?.checkThis ?? [])],
  );
  // What a fill-in of this draft did: how many empty boxes it filled and how many answers it left alone.
  const [fillNote, setFillNote] = useState<{ added: number; kept: number } | null>(null);
  const [extras, setExtras] = useState<ExtraAnswers>(project?.extraFields ?? {});
  const [extraErrors, setExtraErrors] = useState<Record<string, string>>(carry?.extraErrors ?? {});
  const [errors, setErrors] = useState<Errors>(carry?.errors ?? {});
  const [formId, setFormId] = useState(project?.formId ?? "");
  const [trends, setTrends] = useState<PriceTrendRow[]>(() => trendRowsOf(project));
  const [trendErrors, setTrendErrors] = useState<ReturnType<typeof trendProblems>>({});
  // A new project of the admin's starts with the question "who is it for?", before the first step.
  const [pickingBuilder, setPickingBuilder] = useState(admin && project === null);
  const [step, setStep] = useState<WizardStep>(() =>
    project === null
      ? "type"
      : openingStep({ requested: requestedStep, project, admin, extraBoxes }),
  );
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  // After "Fix this" or "Edit" on the review, Continue goes straight back to it.
  const [returnToReview, setReturnToReview] = useState(false);
  const [askBeforeClearing, setAskBeforeClearing] = useState<{
    lost: LostBox[];
    apply: () => void;
  } | null>(null);
  const attemptKey = useRef<string | null>(null);
  // Steps that were left with Back and so not saved: they are saved before the project is sent.
  const unsaved = useRef<Set<DraftStep>>(new Set(carry?.unsaved));
  const firstRender = useRef(true);
  // The Admin step's boxes (page title, address, description, enquiry form, price trends) are saved by their own action.
  const adminTouched = useRef(false);

  const media = useProjectMediaState({ projectId, project, mediaBaseUrl, storage });

  // --- where the person is ------------------------------------------------------------------------------------

  useEffect(() => {
    trackAnalyticsEvent("builder_project_step", { step, mode });
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    const heading = document.getElementById("wizard-title");
    heading?.focus?.();
    heading?.scrollIntoView?.({ block: "start" });
  }, [step, mode]);

  // The notes of the new project's wizard are used once: this wizard has them now.
  useEffect(() => {
    if (projectId !== null) dropCarry(projectId);
  }, [projectId]);

  useEffect(() => {
    const onPop = () => {
      const asked = new URLSearchParams(window.location.search).get("step");
      setStep(parseStep(asked, steps) ?? "type");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [steps]);

  const move = (next: WizardStep) => {
    // Opening the review is the person's first look at what is missing: from then on the steps are marked.
    if (next === "review") setAttempted(true);
    setFillNote(null);
    setStep(next);
    window.history.pushState(null, "", `${window.location.pathname}?step=${next}`);
  };

  const after = (from: WizardStep): WizardStep => {
    if (returnToReview) return "review";
    return steps[steps.indexOf(from) + 1] ?? "review";
  };

  // --- the boxes ----------------------------------------------------------------------------------------------

  const apply = (name: ProjectFieldName, value: ProjectFieldValues[ProjectFieldName]) => {
    if (name === "slug" || name === "seoTitle" || name === "seoDescription") {
      adminTouched.current = true;
    }
    setValues((now) => reconcile({ ...now, [name]: value }));
    setErrors((now) => ({ ...now, [name]: undefined }));
    setUnchecked((now) => now.filter((one) => one !== name));
  };

  /** A fill-in of a draft: the empty boxes take the answer and are marked; boxes with an answer are left as they are. */
  const takeFill = (filled: Partial<ProjectFieldValues>, marks: readonly ProjectFieldName[]) => {
    const merged = mergeFillIntoDraft(values, { values: filled, marks });
    setValues(merged.values);
    setUnchecked((now) => [...new Set([...now, ...merged.added])]);
    // The steps that got new answers are saved with the others, so nothing filled here is lost on Back or Save and exit.
    for (const name of merged.added) {
      const where = STEP_OF_BOX[name];
      if ((DRAFT_STEPS as readonly string[]).includes(where)) {
        unsaved.current.add(where as DraftStep);
      }
    }
    setFillNote({ added: merged.added.length, kept: merged.kept });
    trackAnalyticsEvent("builder_ai_fill_draft", {
      boxes: merged.added.length,
      kept: merged.kept,
    });
  };

  const change: ProjectStepBaseProps["onChange"] = (name, value) => {
    if (
      step === "type" &&
      (name === "projectType" ||
        name === "propertyType" ||
        name === "offerType" ||
        name === "saleType")
    ) {
      const lost = lostByChange(values, name, String(value));
      if (lost.length > 0) {
        setAskBeforeClearing({ lost, apply: () => apply(name, value) });
        return;
      }
    }
    apply(name, value);
  };

  const applies = appliesOf(values);
  const buyersSee = useBuyersSee(values);

  const problemFields = projectProblems(values, { needsBuilder: admin && projectId === null });
  const lackingExtras = missingExtras(extraBoxes, values.propertyType, extras);

  /** What a step's own boxes lack, shown on the boxes. Returns true when the step may go on. */
  const checkStep = (which: WizardStep): boolean => {
    const found = problemsOfStep(which, values, { needsBuilder: admin && projectId === null });
    const lacking = which === "media" ? lackingExtras : [];
    const mapped: Errors = {};
    if (which === "admin") {
      const trendsFound = trendProblems(trends);
      setTrendErrors(trendsFound);
      if (Object.keys(trendsFound).length > 0) mapped.priceTrends = words.admin.trendsFix;
    }
    for (const [name, problem] of Object.entries(found)) {
      mapped[name as ProjectFieldName] = words.problems[problem];
    }
    setErrors((now) => {
      const kept = Object.fromEntries(
        Object.entries(now).filter(
          ([name]) => !(name in STEP_OF_BOX) || STEP_OF_BOX[name as ProjectFieldName] !== which,
        ),
      );
      return { ...kept, ...mapped };
    });
    setExtraErrors(
      Object.fromEntries(
        lacking.map((id) => [id, fieldErrorText(everything, { key: "validation.required" })]),
      ),
    );
    if (Object.keys(found).length > 0 || lacking.length > 0 || mapped.priceTrends) {
      trackAnalyticsEvent("builder_project_step_problems", {
        step: which,
        count: Object.keys(found).length + lacking.length + (mapped.priceTrends ? 1 : 0),
      });
      return false;
    }
    // The person has seen this step's boxes: what the AI filled on it is no longer waiting to be checked.
    setUnchecked((now) => now.filter((one) => STEP_OF_BOX[one] !== which));
    return true;
  };

  /** What the server said about boxes, in words, and the first step it is about. Changes nothing on the page. */
  const readServerErrors = (
    failure: Failure,
  ): { mapped: Errors; extraMapped: Record<string, string>; target: WizardStep | null } => {
    const mapped: Errors = {};
    const extraMapped: Record<string, string> = {};
    for (const [path, problems] of Object.entries(failure.fieldErrors ?? {})) {
      const first = problems[0];
      if (!first) continue;
      if (path.startsWith("extraFields.")) {
        extraMapped[path.slice("extraFields.".length)] = fieldErrorText(everything, first);
        continue;
      }
      const field = errorFieldOf(path);
      if (field && mapped[field] === undefined) mapped[field] = fieldErrorText(everything, first);
    }
    const where = new Set<WizardStep>([
      ...(Object.keys(mapped) as ProjectErrorField[]).map(stepOfField),
      ...(Object.keys(extraMapped).length > 0 ? (["media"] as const) : []),
    ]);
    return { mapped, extraMapped, target: steps.find((one) => where.has(one)) ?? null };
  };

  /** What the server said about boxes, put on the boxes. Returns the first step it is about, or null. */
  const showServerErrors = (failure: Failure): WizardStep | null => {
    const { mapped, extraMapped, target } = readServerErrors(failure);
    if (Object.keys(mapped).length === 0 && Object.keys(extraMapped).length === 0) return null;
    setErrors((now) => ({ ...now, ...mapped }));
    setExtraErrors((now) => ({ ...now, ...extraMapped }));
    return target;
  };

  /** A failure that is not about a box is said in a toast; the draft cap has its own message on the page. */
  const reportFailure = (failure: Failure) => {
    if (failure.code === "FORBIDDEN" && failure.reason === "DRAFT_LIMIT") {
      setLimitReached(true);
      return;
    }
    notify.error(failureText(everything, failure));
  };

  // --- saving -------------------------------------------------------------------------------------------------

  /** The boxes of one saved step, with what the media step adds. */
  const payloadOfStep = (which: DraftStep): Record<string, unknown> => {
    const payload: Record<string, unknown> = { step: which, ...boxesOfStep(which, values) };
    if (which === "media") {
      const paths = media.pathsToSend();
      payload.extraFields = extras;
      payload.images = paths.images;
      payload.floorPlans = paths.floorPlans;
      payload.elevations = paths.elevations;
      payload.plotImages = paths.plotImages;
      payload.videos = media.videos;
      payload.brochure = paths.brochure[0] ?? null;
    }
    return payload;
  };

  /** Saves one step of the draft. True when it was saved; otherwise the reason is on the page. */
  const saveOne = async (which: DraftStep): Promise<boolean> => {
    if (projectId === null) return false;
    const result = await actions.saveStep({ projectId, ...payloadOfStep(which) });
    if (!result.ok) {
      const target = showServerErrors(result);
      if (target === null) reportFailure(result);
      else if (target !== step) move(target);
      return false;
    }
    unsaved.current.delete(which);
    // A rename can make the server suggest a new page address; the Admin step shows the stored one.
    const stored = result.data.slug;
    if (stored) setValues((now) => (now.slug === stored ? now : { ...now, slug: stored }));
    if (which === "media") await media.afterSave();
    return true;
  };

  /** What the whole form sends when the admin saves it: every box, the enquiry form and the price trends. */
  const wholeForm = (): Record<string, unknown> => ({
    extraFields: extras,
    ...payloadOf(
      {
        values,
        formId,
        videos: media.videos,
        media: media.pathsToSend(),
        trends,
      },
      { scope, projectId },
    ),
  });

  /**
   * The Admin step's boxes belong to no draft step: their own action saves them, and it does not ask for a complete
   * project, so an incomplete draft keeps them. True when they are saved or there was nothing to save.
   */
  const saveAdminBoxes = async (): Promise<boolean> => {
    if (!admin || project === null || !draft) return true;
    if (!adminTouched.current) return true;
    const result = await actions.saveAdmin?.({
      projectId: project.id,
      slug: values.slug,
      seoTitle: values.seoTitle,
      seoDescription: values.seoDescription,
      formId,
      priceTrends: trendsToSend(trends),
    });
    if (!result) return true;
    if (!result.ok) {
      const target = showServerErrors(result);
      if (target === null) reportFailure(result);
      else if (target !== step) move(target);
      return false;
    }
    adminTouched.current = false;
    return true;
  };

  /**
   * Makes the draft from steps 1 and 2, then saves the later steps' answers the AI filled (a new project holds them in
   * the browser, and the page is about to be replaced by the draft's own). A step the server refuses is not lost and
   * does not stop the rest: its boxes and the server's words go to the draft's wizard (ADR-256).
   */
  const startDraft = async (): Promise<StartedDraft | null> => {
    attemptKey.current ??= crypto.randomUUID();
    const result = await actions.create({
      idempotencyKey: attemptKey.current,
      ...(admin ? { builderId: values.builderId } : {}),
      ...boxesOfStep("type", values),
      ...boxesOfStep("place", values),
    });
    if (!result.ok) {
      const target = showServerErrors(result);
      if (target === null) reportFailure(result);
      else if (target !== step) move(target);
      return null;
    }
    trackAnalyticsEvent("builder_project_draft_created", {});
    const draftId = result.data.projectId;

    const refused: DraftStep[] = [];
    const mapped: Errors = {};
    const extraMapped: Record<string, string> = {};
    const where = new Set<WizardStep>();
    let said = false;
    for (const which of LATER_STEPS) {
      if (!stepHasAnswers(which, values)) continue;
      let failure: Failure | null = null;
      try {
        const saved = await actions.saveStep({ projectId: draftId, ...payloadOfStep(which) });
        if (!saved.ok) failure = saved;
      } catch {
        failure = { ok: false, code: "INTERNAL" };
      }
      if (failure === null) continue;
      refused.push(which);
      const read = readServerErrors(failure);
      Object.assign(mapped, read.mapped);
      Object.assign(extraMapped, read.extraMapped);
      where.add(read.target ?? which);
      // A failure that is not about a box is said once, in a toast.
      if (read.target === null && !said) {
        said = true;
        reportFailure(failure);
      }
    }
    const carry: WizardCarry = {
      checkThis: [...unchecked],
      unsaved: refused,
      values: Object.assign({}, ...refused.map((which) => boxesOfStep(which, values))),
      errors: mapped,
      extraErrors: extraMapped,
    };
    return {
      projectId: draftId,
      carry,
      refused: refused.length > 0,
      landing: steps.find((one) => where.has(one)) ?? "price",
    };
  };

  /** Goes to the new draft's own address, handing on what the first wizard knows (the marks, a refused step). */
  const openDraft = (started: StartedDraft) => {
    holdCarry(started.projectId, started.carry);
    router.replace(`${editBase}/${started.projectId}?step=${started.landing}`);
  };

  const onContinue = async () => {
    if (saving) return;
    setLimitReached(false);
    if (pickingBuilder) {
      const missing = projectProblems(values, { needsBuilder: true }).builderId;
      if (missing) {
        setErrors((now) => ({ ...now, builderId: words.problems[missing] }));
        return;
      }
      setPickingBuilder(false);
      return;
    }
    if (!checkStep(step)) return;
    if (step === "media" && media.uploading) {
      notify.error(words.media.wait);
      return;
    }
    if (project === null) {
      if (step !== "place") {
        move(after(step));
        return;
      }
      setSaving(true);
      try {
        const started = await startDraft();
        if (started !== null) openDraft(started);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!draft || step === "review") {
      setReturnToReview(false);
      move(after(step));
      return;
    }
    if (step === "admin") {
      setSaving(true);
      try {
        if (await saveAdminBoxes()) {
          setReturnToReview(false);
          move(after(step));
        }
      } finally {
        setSaving(false);
      }
      return;
    }
    setSaving(true);
    try {
      if (await saveOne(step as DraftStep)) {
        const next = after(step);
        setReturnToReview(false);
        move(next);
      }
    } finally {
      setSaving(false);
    }
  };

  const onBack = () => {
    if (saving) return;
    const index = steps.indexOf(step);
    if (index <= 0) {
      // The first step of a new project of the admin's goes back to "who is it for?".
      if (admin && project === null) setPickingBuilder(true);
      return;
    }
    if (draft && project !== null && (DRAFT_STEPS as readonly string[]).includes(step)) {
      unsaved.current.add(step as DraftStep);
    }
    setReturnToReview(false);
    move(steps[index - 1] as WizardStep);
  };

  /** "Save and exit" is lenient: only the place step must name the project (the database asks for it). */
  const checkStepForExit = (which: DraftStep): boolean =>
    which === "place" ? checkStep("place") : true;

  const onSaveExit = async () => {
    if (saving) return;
    setLimitReached(false);
    if (project === null) {
      if (!checkStep("place")) return;
      setSaving(true);
      try {
        const started = await startDraft();
        if (started !== null && started.refused) {
          // The draft is made and what it accepted is saved; the refused step opens with its message instead of
          // being dropped by leaving.
          openDraft(started);
        } else if (started !== null) {
          notify.success(words.toast.draftSaved.title, {
            description: words.toast.draftSaved.text,
          });
          router.push(listHref);
        }
      } finally {
        setSaving(false);
      }
      return;
    }
    setSaving(true);
    try {
      const pending = new Set<DraftStep>(unsaved.current);
      if ((DRAFT_STEPS as readonly string[]).includes(step)) pending.add(step as DraftStep);
      for (const which of DRAFT_STEPS) {
        if (!pending.has(which)) continue;
        if (which === step && !checkStepForExit(which)) return;
        if (!(await saveOne(which))) return;
      }
      // The Admin step's boxes are saved on their own, complete or not.
      if (!(await saveAdminBoxes())) return;
      notify.success(words.toast.draftSaved.title, { description: words.toast.draftSaved.text });
      router.push(listHref);
    } finally {
      setSaving(false);
    }
  };

  // --- sending ------------------------------------------------------------------------------------------------

  type Found = { id: string; label: string; message: string; where: WizardStep };
  const found: Found[] = [
    ...(Object.entries(problemFields) as [ProjectFieldName, keyof typeof words.problems][]).map(
      ([name, problem]) => ({
        id: name,
        label: words.fieldLabels[name],
        message: words.problems[problem],
        where: STEP_OF_BOX[name],
      }),
    ),
    ...lackingExtras.map((id) => ({
      id: `extra-${id}`,
      label: extraBoxes.find((box) => box.id === id)?.label ?? id,
      message: fieldErrorText(everything, { key: "validation.required" }),
      where: "media" as WizardStep,
    })),
    // What the server found that the page's own check did not (a page address taken, say).
    ...(Object.entries(errors) as [ProjectErrorField, string | undefined][])
      .filter(
        ([field, message]) =>
          message !== undefined && field in STEP_OF_BOX && !(field in problemFields),
      )
      .map(([field, message]) => ({
        id: field,
        label: words.fieldLabels[field as ProjectFieldName],
        message: message as string,
        where: STEP_OF_BOX[field as ProjectFieldName],
      })),
  ];

  const onSend = async () => {
    if (saving) return;
    setAttempted(true);
    setSendFailed(false);
    if (found.length > 0) {
      trackAnalyticsEvent("builder_project_send_blocked", { count: found.length });
      document.getElementById("project-review-problems")?.scrollIntoView?.({ block: "start" });
      return;
    }
    if (media.uploading) {
      notify.error(words.media.wait);
      return;
    }
    if (project === null) return;
    if (admin) {
      const trendsFound = trendProblems(trends);
      setTrendErrors(trendsFound);
      if (Object.keys(trendsFound).length > 0) {
        setErrors((now) => ({ ...now, priceTrends: words.admin.trendsFix }));
        move("admin");
        return;
      }
    }
    setSaving(true);
    try {
      if (draft) {
        for (const which of DRAFT_STEPS) {
          if (unsaved.current.has(which) && !(await saveOne(which))) return;
        }
        if (!(await saveAdminBoxes())) return;
        const result = await actions.submit({ projectId: project.id });
        if (!result.ok) {
          const target = showServerErrors(result);
          if (target !== null) move("review");
          else {
            setSendFailed(true);
            reportFailure(result);
          }
          return;
        }
        trackAnalyticsEvent("builder_project_sent", { mode });
        notify.success(words.toast.sent.title, { description: words.toast.sent.text });
      } else {
        const result = await actions.update(wholeForm());
        if (!result.ok) {
          const target = showServerErrors(result);
          if (target !== null) move("review");
          else {
            setSendFailed(true);
            reportFailure(result);
          }
          return;
        }
        await media.afterSave();
        trackAnalyticsEvent("builder_project_sent", { mode });
        // The admin's save needs no new approval; a builder's change goes back for it.
        const said = admin ? words.admin.saved : words.toast.changesSent;
        notify.success(said.title, { description: said.text });
      }
      router.push(listHref);
    } finally {
      setSaving(false);
    }
  };

  // --- what each step shows ----------------------------------------------------------------------------------

  const { options } = words;
  const card = (value: string, label: string): ProjectStepOption => {
    const hint = options.hints[value];
    return hint ? { value, label, hint } : { value, label };
  };
  const stepOptions = {
    type: {
      projectTypes: [
        card("residential", options.projectType.residential),
        card("commercial", options.projectType.commercial),
      ],
      propertyTypes: propertyTypesFor(values.projectType).map((type) =>
        card(type, options.propertyType[type] ?? type),
      ),
      offerTypes: [card("sale", options.offerType.sale), card("rent", options.offerType.rent)],
      saleTypes: [card("new", options.saleType.new), card("resale", options.saleType.resale)],
      plotStatuses: [
        card("investment", options.plotStatus.investment),
        card("ready_to_build", options.plotStatus.ready_to_build),
      ],
      villaTypes: [
        card("duplex", options.villaType.duplex),
        card("row_house", options.villaType.row_house),
        card("individual", options.villaType.individual),
      ],
    },
    cities: TAMIL_NADU_DISTRICTS.map((district) => ({ value: district, label: district })),
    priceTypes: priceTypesFor(values.projectType, values.offerType).map((type) => ({
      value: type,
      label: options.priceType[type]?.label ?? type,
      ...(options.priceType[type]?.hint ? { hint: options.priceType[type].hint } : {}),
    })),
    status: {
      // A resale is never a new launch (ADR-275).
      statuses: [
        ...(statusFitsSaleType("new_launch", values.saleType)
          ? [card("new_launch", options.status.new_launch)]
          : []),
        card("under_construction", options.status.under_construction),
        card("ready_to_move", options.status.ready_to_move),
      ],
      reraStatuses: [
        card("registered", options.rera.registered),
        card("applied", options.rera.applied),
        card("not_applicable", options.rera.not_applicable),
      ],
    },
  };

  const fieldErrors = Object.fromEntries(
    Object.entries(errors).filter(([field, message]) => message && field in STEP_OF_BOX),
  ) as Partial<Record<ProjectFieldName, string>>;
  const base = { values, errors: fieldErrors, onChange: change, disabled: saving };

  const mediaWords = {
    ...words.media.files,
    groups: {
      ...words.media.files.groups,
      // A plot is asked for its photos only, and they are the project's images (ADR-239).
      images:
        values.propertyType === "plot" ? words.media.plotPhotos : words.media.files.groups.images,
    },
  };

  const mediaBox = (
    <ProjectMedia
      groups={{
        images: { items: media.media.images, ...(errors.images ? { error: errors.images } : {}) },
        floorPlans: {
          items: media.media.floorPlans,
          ...(errors.floorPlans ? { error: errors.floorPlans } : {}),
        },
        elevations: {
          items: media.media.elevations,
          ...(errors.elevations ? { error: errors.elevations } : {}),
        },
        plotImages: {
          items: media.media.plotImages,
          ...(errors.plotImages ? { error: errors.plotImages } : {}),
        },
        brochure: {
          items: media.media.brochure,
          ...(errors.brochure ? { error: errors.brochure } : {}),
        },
      }}
      videos={media.videos}
      {...(errors.videos ? { videosError: errors.videos } : {})}
      hide={hiddenMediaGroups(values.propertyType)}
      locked={projectId === null}
      disabled={saving}
      words={mediaWords}
      {...(media.reduce ? { reduce: media.reduce } : {})}
      onFiles={(group, files) => void media.addFiles(group, files)}
      onRemove={media.removeFile}
      onVideosChange={media.setVideos}
    />
  );

  const extraFields = boxesFor(extraBoxes, values.propertyType).map((box) => (
    <FormField
      key={box.id}
      label={box.label}
      required={box.required}
      optionalLabel={words.media.extrasOptional}
      {...(box.hint ? { hint: box.hint } : {})}
      {...(extraErrors[box.id] ? { error: extraErrors[box.id] as string } : {})}
    >
      <Input
        value={extras[box.id] ?? ""}
        maxLength={EXTRA_VALUE_MAX}
        disabled={saving}
        onChange={(event) => setExtras({ ...extras, [box.id]: event.target.value })}
      />
    </FormField>
  ));

  const builderName = builders.find((builder) => builder.id === values.builderId)?.name ?? "";
  const builderChoices = builders
    .filter((builder) => projectId === null || builder.id === values.builderId)
    .map((builder) => ({ value: builder.id, label: builder.name }));

  const trendMessages = Object.fromEntries(
    Object.entries(trendErrors).map(([id, problem]) => [
      id,
      {
        ...(problem.month === "missing" ? { month: words.admin.trendErrors.monthMissing } : {}),
        ...(problem.month === "twice" ? { month: words.admin.trendErrors.monthTwice } : {}),
        ...(problem.price === "missing" ? { price: words.admin.trendErrors.priceMissing } : {}),
        ...(problem.price === "number" ? { price: words.admin.trendErrors.priceNumber } : {}),
        ...(problem.price === "range" ? { price: words.admin.trendErrors.priceRange } : {}),
      },
    ]),
  );

  const enquiryBox = (
    <FormField label={words.admin.enquiryTitle} hint={words.admin.enquiryText}>
      <Select
        value={formId}
        disabled={saving}
        onChange={(event) => {
          adminTouched.current = true;
          setFormId(event.target.value);
        }}
      >
        <option value="">{words.admin.enquiryStandard}</option>
        {forms.map((form) => (
          <option key={form.id} value={form.id}>
            {form.name}
          </option>
        ))}
      </Select>
    </FormField>
  );

  const trendsBox =
    projectId === null ? null : (
      <PriceTrendsEditor
        rows={trends}
        errors={trendMessages}
        max={TREND_MONTHS_MAX}
        disabled={saving}
        words={words.admin.trends}
        onAdd={() => {
          adminTouched.current = true;
          setTrends((now) => [...now, { id: nextTrendId(), month: "", price: "" }]);
        }}
        onRemove={(id) => {
          adminTouched.current = true;
          setTrends((now) => now.filter((row) => row.id !== id));
        }}
        onChange={(id, field, value) => {
          adminTouched.current = true;
          setTrends((now) => now.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
        }}
      />
    );

  const goEdit = (which: WizardStep) => {
    setReturnToReview(true);
    move(which);
  };

  const label = (text: string | undefined, fallback: string) => text ?? fallback;
  const reviewRows: ReviewRow[] = (() => {
    const row = (id: WizardStep, value: ReactNode): ReviewRow => ({
      id,
      label: words.steps[id].label,
      value,
      editText: words.buttons.edit,
      editFor: words.steps[id].label,
      onEdit: () => goEdit(id),
    });
    const kinds = [
      label(options.projectType[values.projectType as "residential"], ""),
      label(options.propertyType[values.propertyType], ""),
      applies.offerType ? label(options.offerType[values.offerType as "sale"], "") : "",
      applies.saleType ? label(options.saleType[values.saleType as "new"], "") : "",
      applies.plotStatus ? label(options.plotStatus[values.plotStatus as "investment"], "") : "",
      applies.villaType ? label(options.villaType[values.villaType as "duplex"], "") : "",
    ].filter((part) => part !== "");
    const statusParts = [
      label(options.status[values.projectStatus as "new_launch"], ""),
      applies.possession ? values.possessionDate : "",
      label(options.rera[values.reraStatus as "registered"], ""),
      values.reraStatus === "registered" ? values.reraNumber : "",
    ].filter((part) => part !== "");
    const place = [values.name, values.locality, values.city].filter((part) => part.trim() !== "");
    return [
      row("type", kinds.join(" · ")),
      row("place", place.join(", ")),
      row("price", buyersSee ?? ""),
      row("status", statusParts.join(" · ")),
      row("media", values.description.trim().slice(0, 160)),
      ...(admin
        ? [row("admin", [builderName, values.slug].filter((part) => part !== "").join(" · "))]
        : []),
    ];
  })();

  const reviewProblems: ReviewProblem[] = found.map((one) => ({
    id: one.id,
    label: one.label,
    message: one.message,
    fixText: words.buttons.fixThis,
    fixFor: one.label,
    onFix: () => goEdit(one.where),
  }));

  const errorSteps = new Set<WizardStep>([
    ...(Object.keys(fieldErrors) as ProjectFieldName[]).map((name) => STEP_OF_BOX[name]),
    ...(Object.keys(extraErrors).length > 0 ? (["media"] as const) : []),
    ...(Object.keys(trendErrors).length > 0 ? (["admin"] as const) : []),
    ...(attempted ? found.map((one) => one.where) : []),
  ]);

  const position = steps.indexOf(step);
  const stepList: Step[] = steps.map((one, index) => ({
    label: words.steps[one].label,
    description: words.steps[one].description,
    state: errorSteps.has(one)
      ? "error"
      : index < position
        ? "done"
        : index === position
          ? "current"
          : "upcoming",
    ...(errorSteps.has(one) ? { stateLabel: words.shell.needsAttention } : {}),
  }));

  const content = (() => {
    if (pickingBuilder) {
      return (
        <ProjectStepFrame title={words.admin.startTitle} intro={words.admin.startText}>
          <FormField
            label={words.admin.builder}
            required
            hint={words.admin.builderHint}
            {...(errors.builderId ? { error: errors.builderId } : {})}
          >
            <Select
              value={values.builderId}
              onChange={(event) => change("builderId", event.target.value)}
            >
              <option value="">{words.admin.unset}</option>
              {builderChoices.map((builder) => (
                <option key={builder.value} value={builder.value}>
                  {builder.label}
                </option>
              ))}
            </Select>
          </FormField>
        </ProjectStepFrame>
      );
    }
    switch (step) {
      case "type":
        return (
          <ProjectStepType
            {...base}
            options={stepOptions.type}
            applies={{
              offerType: applies.offerType,
              saleType: applies.saleType,
              plotStatus: applies.plotStatus,
              villaType: applies.villaType,
            }}
            words={words.type}
          />
        );
      case "place":
        return (
          <ProjectStepPlace
            {...base}
            options={{ cities: stepOptions.cities }}
            {...(placePicker ? { placePicker } : {})}
            words={words.place}
          />
        );
      case "price":
        return (
          <ProjectStepPrice
            {...base}
            options={{ priceTypes: stepOptions.priceTypes }}
            applies={applies}
            buyersSee={buyersSee}
            words={words.price}
          />
        );
      case "status":
        return (
          <ProjectStepStatus
            {...base}
            options={stepOptions.status}
            applies={{ possession: applies.possession }}
            // A live project that was waiting for its number: adding it alone does not take the project down.
            {...(project?.moderation === "approved" && project.reraStatus === "applied"
              ? { reraNumberHint: words.status.reraNumberHint }
              : {})}
            words={words.status}
          />
        );
      case "media":
        return (
          <ProjectStepMedia
            {...base}
            media={mediaBox}
            {...(extraFields.length > 0 ? { extras: extraFields } : {})}
            amenitySuggestions={words.media.suggestions}
            words={words.media}
          />
        );
      case "admin":
        return (
          <div className="flex flex-col gap-6">
            {errors.priceTrends ? <Alert tone="danger" title={errors.priceTrends} /> : null}
            <ProjectStepAdmin
              {...base}
              builders={builderChoices}
              enquiryForm={enquiryBox}
              priceTrends={trendsBox}
              words={words.admin}
            />
          </div>
        );
      default:
        return (
          <div className="flex flex-col gap-6">
            {draft || admin ? null : (
              <Alert tone="warning" title={words.reapproval.title}>
                {words.reapproval.text}
              </Alert>
            )}
            <div id="project-review-problems">
              <ProjectStepReview words={words.review} problems={reviewProblems} rows={reviewRows} />
            </div>
          </div>
        );
    }
  })();

  const markedHere = unchecked.filter((one) =>
    step === "review" ? true : STEP_OF_BOX[one] === step,
  );
  const checkNote =
    markedHere.length === 0 || pickingBuilder ? null : (
      <Alert
        tone="warning"
        title={step === "review" ? words.checkThis.reviewTitle : words.checkThis.title}
        className="mb-6"
      >
        {(step === "review" ? words.checkThis.reviewText : words.checkThis.text)(
          markedHere.map((one) => words.fieldLabels[one]).join(", "),
        )}
      </Alert>
    );
  const fillNoteWords = (() => {
    if (fillNote === null) return null;
    const draftWords = (key: string, count: number) =>
      everything(`builderPortal.postProject.ai.draft.${key}`, { count });
    const title =
      fillNote.added === 0
        ? draftWords("nothingNew.title", 0)
        : draftWords("filled.title", fillNote.added);
    const text =
      fillNote.kept === 0 && fillNote.added > 0
        ? null
        : draftWords(fillNote.added === 0 ? "nothingNew.text" : "kept.text", fillNote.kept);
    return { title, text };
  })();
  const fillPanel =
    aiFill !== undefined && project !== null && draft && step === "type" && !pickingBuilder ? (
      <div className="mb-6 flex flex-col gap-4">
        <ProjectFillPanel config={aiFill} onFilled={takeFill} />
        {fillNoteWords !== null ? (
          <Alert tone="info" title={fillNoteWords.title}>
            {fillNoteWords.text}
          </Alert>
        ) : null}
      </div>
    ) : null;
  const last = step === "review";
  const canSaveExit = pickingBuilder ? false : project === null ? step === "place" : draft;

  const banner =
    admin && !pickingBuilder && builderName !== "" ? (
      <ProjectEditingBanner title={words.admin.bannerTitle(builderName)}>
        {words.admin.bannerText}
      </ProjectEditingBanner>
    ) : null;
  const alert =
    banner || limitReached || sendFailed ? (
      <div className="flex flex-col gap-3">
        {banner}
        {limitReached ? (
          <Alert tone="warning" title={words.draftLimit(OPEN_DRAFTS_MAX).title}>
            <p>{words.draftLimit(OPEN_DRAFTS_MAX).text}</p>
            <p className="mt-2">
              <Link href={listHref}>{words.drafts.heading}</Link>
            </p>
          </Alert>
        ) : null}
        {sendFailed ? (
          <Alert tone="danger" title={words.sendFailed.title}>
            {words.sendFailed.text}
          </Alert>
        ) : null}
      </div>
    ) : null;

  return (
    <>
      <WizardShell
        title={draft ? words.shell.title : words.shell.editTitle}
        emphasis={draft ? words.shell.emphasis : words.shell.editEmphasis}
        description={draft ? words.shell.description : words.shell.editDescription}
        steps={stepList}
        progressLabel={words.shell.progress(position + 1, steps.length, words.steps[step].label)}
        className="px-0 py-2 pb-24 md:px-0 md:py-4 md:pb-10"
        {...(alert ? { alert } : {})}
        footer={
          <WizardFooter
            {...(position > 0 || (admin && project === null && !pickingBuilder)
              ? { back: { label: words.buttons.back, onClick: onBack } }
              : {})}
            {...(canSaveExit
              ? { saveDraft: { label: words.buttons.saveExit, onClick: () => void onSaveExit() } }
              : {})}
            next={
              last
                ? {
                    label: saving
                      ? admin && !draft
                        ? words.admin.saving
                        : words.buttons.sending
                      : admin && !draft
                        ? words.admin.save
                        : words.buttons.send,
                    onClick: () => void onSend(),
                    kind: "submit",
                    loading: saving,
                  }
                : {
                    label: words.buttons.continue,
                    onClick: () => void onContinue(),
                    kind: "continue",
                    loading: saving,
                  }
            }
          />
        }
      >
        {fillPanel}
        {checkNote}
        {content}
      </WizardShell>
      <ConfirmDialog
        open={askBeforeClearing !== null}
        onOpenChange={(open) => {
          if (!open) setAskBeforeClearing(null);
        }}
        tone="warning"
        title={words.typeChange.title}
        description={words.typeChange.text(
          (askBeforeClearing?.lost ?? []).map((box) => words.typeChange[box]).join(", "),
        )}
        confirmLabel={words.typeChange.confirm}
        cancelLabel={words.typeChange.cancel}
        onConfirm={() => {
          askBeforeClearing?.apply();
          setAskBeforeClearing(null);
        }}
      />
    </>
  );
}
