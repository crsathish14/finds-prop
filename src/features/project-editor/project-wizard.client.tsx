"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PlacePickerComponent } from "@/components/domain/place-picker";
import { ProjectMedia } from "@/components/domain/project-media";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import type { ProjectStepBaseProps } from "@/components/domain/project-step-frame";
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
import { trackAnalyticsEvent } from "@/features/analytics";
import { failureText, fieldErrorText, type Translator } from "@/i18n/failure-text";
import { notify } from "@/lib/notify";
import { publicEnv } from "@/lib/public-env";
import { TAMIL_NADU_DISTRICTS } from "@/lib/tamil-nadu-districts";
import type { ActionResult } from "@/types/action";
import { OPEN_DRAFTS_MAX } from "./constants";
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
  type ProjectErrorField,
} from "./form";
import type { MediaStorage } from "./media-storage";
import { useProjectMediaState } from "./project-media-state.client";
import type { ProjectDone } from "./project-service";
import { priceTypesFor, propertyTypesFor } from "./rules";
import type { ProjectEditView } from "./view";
import {
  boxesOfStep,
  lostByChange,
  openingStep,
  parseStep,
  problemsOfStep,
  startingValues,
  STEP_OF_BOX,
  stepsOf,
  type LostBox,
  type WizardStep,
} from "./wizard-state";
import { useBuyersSee, useWizardWords } from "./wizard-words.client";
import { DRAFT_STEPS, type DraftStep } from "./draft-steps";

type Failure = Extract<ActionResult<unknown>, { ok: false }>;

/** The actions the wizard calls, handed in by the page (a server action cannot be imported by a client file). */
export type WizardActions = {
  /** Starts a draft from steps 1 and 2. */
  create: (input: Record<string, unknown>) => Promise<ActionResult<ProjectDone>>;
  /** Saves one step of a draft. */
  saveStep: (input: Record<string, unknown>) => Promise<ActionResult<ProjectDone>>;
  /** Sends a complete draft for approval. */
  submit: (input: Record<string, unknown>) => Promise<ActionResult<unknown>>;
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
  /** The media bucket; the tests give their own. */
  storage?: MediaStorage | undefined;
  /** The address of the storage service, for the small pictures; defaults to the project's own. */
  mediaBaseUrl?: string;
};

type Errors = Partial<Record<ProjectErrorField, string>>;

/** The builder's steps: no admin step. */
const STEPS = stepsOf(false);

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
export function ProjectWizard({
  project,
  requestedStep,
  actions,
  listHref,
  editBase,
  placePicker,
  extraBoxes = [],
  storage,
  mediaBaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL,
}: ProjectWizardProps) {
  const router = useRouter();
  const words = useWizardWords();
  const everything = useTranslations() as unknown as Translator;
  const projectId = project?.id ?? null;
  const draft = project === null || project.moderation === "draft";
  const mode = project === null ? "new" : draft ? "draft" : "edit";
  const steps = STEPS;

  const [values, setValues] = useState<ProjectFieldValues>(() => startingValues(project));
  const [extras, setExtras] = useState<ExtraAnswers>(project?.extraFields ?? {});
  const [extraErrors, setExtraErrors] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<WizardStep>(() =>
    project === null
      ? "type"
      : openingStep({ requested: requestedStep, project, admin: false, extraBoxes }),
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
  const unsaved = useRef<Set<DraftStep>>(new Set());
  const firstRender = useRef(true);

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

  useEffect(() => {
    const onPop = () => {
      const asked = new URLSearchParams(window.location.search).get("step");
      setStep(parseStep(asked, STEPS) ?? "type");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const move = (next: WizardStep) => {
    // Opening the review is the person's first look at what is missing: from then on the steps are marked.
    if (next === "review") setAttempted(true);
    setStep(next);
    window.history.pushState(null, "", `${window.location.pathname}?step=${next}`);
  };

  const after = (from: WizardStep): WizardStep => {
    if (returnToReview) return "review";
    return steps[steps.indexOf(from) + 1] ?? "review";
  };

  // --- the boxes ----------------------------------------------------------------------------------------------

  const apply = (name: ProjectFieldName, value: ProjectFieldValues[ProjectFieldName]) => {
    setValues((now) => reconcile({ ...now, [name]: value }));
    setErrors((now) => ({ ...now, [name]: undefined }));
  };

  const change: ProjectStepBaseProps["onChange"] = (name, value) => {
    if (
      step === "type" &&
      (name === "projectType" || name === "propertyType" || name === "offerType")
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

  const problemFields = projectProblems(values, { needsBuilder: false });
  const lackingExtras = missingExtras(extraBoxes, values.propertyType, extras);

  /** What a step's own boxes lack, shown on the boxes. Returns true when the step may go on. */
  const checkStep = (which: WizardStep): boolean => {
    const found = problemsOfStep(which, values, { needsBuilder: false });
    const lacking = which === "media" ? lackingExtras : [];
    const mapped: Errors = {};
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
    if (Object.keys(found).length > 0 || lacking.length > 0) {
      trackAnalyticsEvent("builder_project_step_problems", {
        step: which,
        count: Object.keys(found).length + lacking.length,
      });
      return false;
    }
    return true;
  };

  /** What the server said about boxes, put on the boxes. Returns the first step it is about, or null. */
  const showServerErrors = (failure: Failure): WizardStep | null => {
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
    if (Object.keys(mapped).length === 0 && Object.keys(extraMapped).length === 0) return null;
    setErrors((now) => ({ ...now, ...mapped }));
    setExtraErrors((now) => ({ ...now, ...extraMapped }));
    const where = new Set<WizardStep>([
      ...(Object.keys(mapped) as ProjectErrorField[]).map(stepOfField),
      ...(Object.keys(extraMapped).length > 0 ? (["media"] as const) : []),
    ]);
    return steps.find((one) => where.has(one)) ?? null;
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
    if (which === "media") await media.afterSave();
    return true;
  };

  /** Makes the draft from steps 1 and 2. */
  const startDraft = async (): Promise<string | null> => {
    attemptKey.current ??= crypto.randomUUID();
    const result = await actions.create({
      idempotencyKey: attemptKey.current,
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
    return result.data.projectId;
  };

  const onContinue = async () => {
    if (saving) return;
    setLimitReached(false);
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
        const id = await startDraft();
        if (id !== null) router.replace(`${editBase}/${id}?step=price`);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!draft || step === "review" || step === "admin") {
      setReturnToReview(false);
      move(after(step));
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
    if (index <= 0) return;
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
        const id = await startDraft();
        if (id !== null) {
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
    setSaving(true);
    try {
      if (draft) {
        for (const which of DRAFT_STEPS) {
          if (unsaved.current.has(which) && !(await saveOne(which))) return;
        }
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
        const result = await actions.update({
          extraFields: extras,
          ...payloadOf(
            {
              values,
              formId: "",
              videos: media.videos,
              media: media.pathsToSend(),
              trends: [],
            },
            { scope: "builder", projectId: project.id },
          ),
        });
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
        notify.success(words.toast.changesSent.title, {
          description: words.toast.changesSent.text,
        });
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
      statuses: [
        card("new_launch", options.status.new_launch),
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
    switch (step) {
      case "type":
        return (
          <ProjectStepType
            {...base}
            options={stepOptions.type}
            applies={{
              offerType: applies.offerType,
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
      default:
        return (
          <div className="flex flex-col gap-6">
            {draft ? null : (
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

  const last = step === "review";
  const canSaveExit = project === null ? step === "place" : draft;

  const alert =
    limitReached || sendFailed ? (
      <div className="flex flex-col gap-3">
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
            {...(position > 0 ? { back: { label: words.buttons.back, onClick: onBack } } : {})}
            {...(canSaveExit
              ? { saveDraft: { label: words.buttons.saveExit, onClick: () => void onSaveExit() } }
              : {})}
            next={
              last
                ? {
                    label: saving ? words.buttons.sending : words.buttons.send,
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
