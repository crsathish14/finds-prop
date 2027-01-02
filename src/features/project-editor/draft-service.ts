import { toFieldErrors } from "@/server/actions/field-errors";
import { ActionError } from "@/server/actions/normalise-error";
import { SLUG_MAX, SLUG_MIN } from "./constants";
import {
  completeProjectSchema,
  type CreateDraftInput,
  type CreateMyDraftInput,
  type SaveDraftAdminInput,
  type SaveDraftStepInput,
} from "./draft-schemas";
import { cleanExtras, missingExtras, type ExtraBox } from "./extra-fields";
import { slugFromName, valuesOf } from "./form";
import {
  projectRowFrom,
  trendRowsFrom,
  type ProjectDone,
  type ProjectRow,
  type ProjectStore,
} from "./project-service";
import { priceTypesFor, propertyTypeFits, statusFitsSaleType } from "./rules";
import type { UpdateMyProjectInput } from "./schemas";
import type { ProjectEditView } from "./view";

/**
 * The rules of the stepped flow (ADR-254), apart from the code that reaches the database. A draft is a project in the
 * `draft` state: only that state is saved step by step or deleted here; a sent or live project is edited with the long
 * form's actions, which send a builder's change back to review (BR-41). The database holds who may write what, the
 * number of drafts a builder keeps and the move to `pending`.
 */
export interface DraftStore extends ProjectStore {
  /** One project as stored, or null when there is none (or it is not the builder's). */
  read(projectId: string): Promise<ProjectEditView | null>;
  /** False when nothing was deleted. */
  remove(projectId: string): Promise<boolean>;
  /** `submit_project`: moves a complete draft or rejected project to `pending` and answers its page address. */
  submit(projectId: string): Promise<string>;
}

/** The columns a step writes, besides the ones other answers decide (below). */
const STEP_COLUMNS: Record<SaveDraftStepInput["step"], readonly (keyof ProjectRow)[]> = {
  type: ["project_type"],
  place: [
    "name",
    "slug",
    "city",
    "locality",
    "address",
    "latitude",
    "longitude",
    "advantages",
    "nearby",
  ],
  price: ["price", "land_area_acres"],
  status: ["project_status"],
  media: [
    "contact_phone",
    "description",
    "specifications",
    "amenities",
    "extra_fields",
    "images",
    "floor_plans",
    "elevations",
    "plot_images",
    "videos",
    "brochure_path",
  ],
};

/** Columns that another answer can empty (ADR-148, ADR-214, ADR-233): written on every save, so none is left behind. */
const DEPENDENT_COLUMNS: readonly (keyof ProjectRow)[] = [
  "property_type",
  "offer_type",
  "sale_type",
  "plot_status",
  "villa_type",
  "price_type",
  "security_deposit",
  "maintenance_per_month",
  "area_min_sqft",
  "area_max_sqft",
  "bhk_options",
  "tower_count",
  "floor_count",
  "possession_date",
  "rera_status",
  "rera_applicable",
  "rera_applied_on",
  "rera_number",
  "rera_not_applicable_reason",
];

/** The page address a draft's name and city suggest; a name with no Latin letters still gets one. */
export function draftSlugBase(name: string, city: string): string {
  const base = slugFromName(`${name} ${city}`);
  return base.length >= SLUG_MIN ? base : "project";
}

const SUFFIX_LENGTH = 4;
const stemOf = (base: string): string =>
  base.slice(0, SLUG_MAX - SUFFIX_LENGTH - 1).replace(/-+$/g, "");

/** True when this address was made from this name and city here, so a rename may make it again. */
function isMadeSlug(slug: string, name: string, city: string): boolean {
  const base = draftSlugBase(name, city);
  if (slug === base) return true;
  const tail = slug.slice(stemOf(base).length);
  return slug.startsWith(stemOf(base)) && /^-[0-9a-f]{4}$/.test(tail);
}

const slugTaken = (error: unknown): boolean =>
  error instanceof ActionError && error.fieldErrors?.slug?.[0]?.key === "validation.slugTaken";

/** Writes with the plain address, then, if another project has it, with a short random tail. */
async function withFreeSlug<Result>(
  base: string,
  write: (slug: string) => Promise<Result>,
): Promise<Result> {
  const tailed = () => `${stemOf(base)}-${crypto.randomUUID().slice(0, SUFFIX_LENGTH)}`;
  for (const slug of [base, tailed(), tailed()]) {
    try {
      return await write(slug);
    } catch (error) {
      if (!slugTaken(error)) throw error;
    }
  }
  return write(tailed());
}

/** What a stored project or a step holds for each box: null (or nothing) is an empty box. */
type Boxes = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * The row of a half-finished project: the long form's own rules (`projectRowFrom`), after dropping a choice that no
 * longer fits the answers above it, with empty choices stored as empty.
 */
function draftRowFrom(boxes: Boxes): ProjectRow & {
  name: string;
  slug: string;
  city: string;
  locality: string;
} {
  const projectType = text(boxes.projectType);
  const chosen = text(boxes.propertyType);
  const propertyType = projectType && !propertyTypeFits(projectType, chosen) ? "" : chosen;
  const priceType = priceTypesFor(projectType, text(boxes.offerType)).includes(
    text(boxes.priceType),
  )
    ? text(boxes.priceType)
    : "";
  // The long form's input type asks for every box; a draft has gaps, which `projectRowFrom` reads as empty.
  const row = projectRowFrom({
    ...boxes,
    projectType,
    propertyType,
    priceType,
    projectStatus: text(boxes.projectStatus),
    reraStatus: text(boxes.reraStatus) || "not_applicable",
  } as unknown as UpdateMyProjectInput);
  for (const column of ["project_type", "property_type", "project_status", "price_type"] as const) {
    if (!row[column]) row[column] = null;
  }
  return row;
}

/** Starts a draft from what steps 1 and 2 gave. */
export async function startDraft(
  store: DraftStore,
  input: CreateDraftInput | CreateMyDraftInput,
): Promise<ProjectDone> {
  const builderId = "builderId" in input ? input.builderId : undefined;
  return withFreeSlug(draftSlugBase(input.name, input.city), (slug) =>
    store.insert({ ...draftRowFrom({ ...input, slug }), moderation: "draft" }, builderId),
  );
}

async function ownDraft(store: DraftStore, projectId: string): Promise<ProjectEditView> {
  const project = await store.read(projectId);
  if (!project) throw new ActionError("NOT_FOUND", "That project was not found");
  if (project.moderation !== "draft") {
    throw new ActionError("CONFLICT", "That project is not a draft");
  }
  return project;
}

/** Saves one step of a draft. A box the step did not send keeps what is stored; a blank one is emptied. */
export async function saveStep(
  store: DraftStore,
  input: SaveDraftStepInput,
  extraBoxes: readonly ExtraBox[],
): Promise<ProjectDone> {
  const project = await ownDraft(store, input.projectId);
  const sent: Boxes = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  );
  if (input.step === "media" && input.extraFields !== undefined) {
    sent.extraFields = cleanExtras(extraBoxes, input.extraFields);
  }
  const boxes: Boxes = { ...project, ...sent };
  // Choosing resale on step 1 empties a "new launch" status chosen earlier: it is asked again (ADR-275).
  const dropsStatus =
    input.step === "type" && !statusFitsSaleType(text(boxes.projectStatus), text(boxes.saleType));
  if (dropsStatus) boxes.projectStatus = "";
  // Media that the step did not send is not written back (`projectRowFrom` skips an undefined one).
  for (const key of ["images", "floorPlans", "elevations", "plotImages", "videos", "brochure"]) {
    if (!(key in sent)) boxes[key] = undefined;
  }

  const write = async (slug: string) => {
    const full = draftRowFrom({ ...boxes, slug });
    const columns = [...STEP_COLUMNS[input.step], ...DEPENDENT_COLUMNS];
    if (dropsStatus) columns.push("project_status");
    const row: ProjectRow = Object.fromEntries(
      columns
        .filter((column) => full[column] !== undefined)
        .map((column) => [column, full[column]]),
    );
    const done = await store.update(input.projectId, row);
    if (!done) throw new ActionError("NOT_FOUND", "That project was not found");
    return done;
  };

  if (input.step !== "place") return write(project.slug);
  const base = draftSlugBase(input.name, input.city);
  const renamed = base !== draftSlugBase(project.name, project.city);
  return renamed && isMadeSlug(project.slug, project.name, project.city)
    ? withFreeSlug(base, write)
    : write(project.slug);
}

/**
 * Saves the Admin step of a draft: the page address, title and description, the enquiry form and the price trends. A box
 * the step did not send keeps what is stored; a blank one is emptied. None of it needs a complete project (the whole form
 * is asked when the draft is sent). The page address is still unique (the database says when it is not), and the
 * database lets only the admin write any of these boxes.
 */
export async function saveAdminStep(
  store: DraftStore,
  input: SaveDraftAdminInput,
): Promise<ProjectDone> {
  const project = await ownDraft(store, input.projectId);
  const row: ProjectRow = {};
  if (input.slug !== undefined) row.slug = input.slug;
  if (input.seoTitle !== undefined) row.seo_title = input.seoTitle;
  if (input.seoDescription !== undefined) row.seo_description = input.seoDescription;
  if (input.formId !== undefined) row.form_id = input.formId;
  const stored =
    Object.keys(row).length === 0
      ? ({
          projectId: project.id,
          slug: project.slug,
          previousSlug: null,
          moderation: project.moderation,
          previousModeration: project.moderation,
        } satisfies ProjectDone)
      : await store.update(input.projectId, row);
  if (!stored) throw new ActionError("NOT_FOUND", "That project was not found");
  // A failure here leaves the boxes above saved; the page reads the project again and shows what is stored.
  if (input.priceTrends !== undefined) {
    await store.saveTrends(input.projectId, trendRowsFrom(input.priceTrends));
  }
  return stored;
}

/** Deletes a draft; its files are removed later by the media sweep. */
export async function removeDraft(
  store: DraftStore,
  projectId: string,
): Promise<{ projectId: string }> {
  await ownDraft(store, projectId);
  if (!(await store.remove(projectId))) {
    throw new ActionError("NOT_FOUND", "That project was not found");
  }
  return { projectId };
}

/**
 * Sends a draft, or a rejected project, for approval: what is stored must pass the long form's own schema and answer
 * every required extra box, and the database then checks again and moves it to `pending`.
 */
export async function sendProject(
  store: DraftStore,
  projectId: string,
  extraBoxes: readonly ExtraBox[],
): Promise<{ projectId: string; slug: string }> {
  const project = await store.read(projectId);
  if (!project) throw new ActionError("NOT_FOUND", "That project was not found");
  if (project.moderation !== "draft" && project.moderation !== "rejected") {
    throw new ActionError("CONFLICT", "That project was already sent");
  }
  const values = valuesOf(project);
  const checked = completeProjectSchema.safeParse(values);
  const unanswered = missingExtras(extraBoxes, values.propertyType, project.extraFields);
  if (!checked.success || unanswered.length > 0) {
    throw new ActionError("VALIDATION", "The project is not complete", {
      fieldErrors: {
        ...(checked.success ? {} : toFieldErrors(checked.error, values)),
        ...Object.fromEntries(
          unanswered.map((id) => [`extraFields.${id}`, [{ key: "validation.required" }]]),
        ),
      },
    });
  }
  return { projectId, slug: await store.submit(projectId) };
}
