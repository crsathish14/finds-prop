import { z } from "zod";
import { FILL_PDF_TEXT_MAX } from "./ai-fill-pdf";
import { FILL_TEXT_MAX, FILL_TEXT_MIN } from "./ai-fill-schema";
import { RERA_NUMBER_PATTERN, RERA_STATUSES } from "./constants";
import { propertyTypeFits } from "./rules";
import {
  clearable,
  createMyProjectSchema,
  fieldShape,
  formId,
  mediaShape,
  ownFolder,
  priceTrends,
  uuid,
} from "./schemas";

/**
 * What the stepped flow sends (builder posting plan section 3, ADR-254), built from the boxes of the long form
 * (`schemas.ts`) so the two cannot disagree. A step save is lenient: a box may be left out (unchanged) or blank
 * (cleared), and what is given must be valid. A new draft needs its name, city and locality, which the database asks
 * of every project. Sending for approval asks the whole form (`completeProjectSchema`). Nothing here says who is
 * asking or what state the project is in.
 */
const typeShape = {
  projectType: clearable(fieldShape.projectType),
  propertyType: clearable(fieldShape.propertyType),
  offerType: fieldShape.offerType,
  saleType: fieldShape.saleType,
  plotStatus: fieldShape.plotStatus,
  villaType: fieldShape.villaType,
};

const placeShape = {
  name: fieldShape.name,
  city: fieldShape.city,
  locality: fieldShape.locality,
  address: fieldShape.address,
  latitude: fieldShape.latitude,
  longitude: fieldShape.longitude,
  advantages: fieldShape.advantages,
  nearby: fieldShape.nearby,
};

const priceShape = {
  price: clearable(fieldShape.price),
  priceType: clearable(fieldShape.priceType),
  securityDeposit: fieldShape.securityDeposit,
  maintenancePerMonth: fieldShape.maintenancePerMonth,
  areaMinSqft: fieldShape.areaMinSqft,
  areaMaxSqft: fieldShape.areaMaxSqft,
  bhkOptions: fieldShape.bhkOptions,
  landAreaAcres: fieldShape.landAreaAcres,
  towerCount: fieldShape.towerCount,
  floorCount: fieldShape.floorCount,
};

const statusShape = {
  projectStatus: clearable(fieldShape.projectStatus),
  possessionDate: fieldShape.possessionDate,
  reraStatus: z.enum(RERA_STATUSES, { error: "validation.invalid" }).optional(),
  reraAppliedOn: fieldShape.reraAppliedOn,
  reraNumber: fieldShape.reraNumber,
  reraNotApplicableReason: fieldShape.reraNotApplicableReason,
};

const detailShape = {
  contactPhone: fieldShape.contactPhone,
  description: fieldShape.description,
  specifications: fieldShape.specifications,
  amenities: fieldShape.amenities,
  extraFields: fieldShape.extraFields,
  ...mediaShape,
};

type TypeBoxes = {
  projectType?: string | null | undefined;
  propertyType?: string | null | undefined;
};

function typeRules(value: TypeBoxes, problems: z.RefinementCtx): void {
  if (
    value.projectType &&
    value.propertyType &&
    !propertyTypeFits(value.projectType, value.propertyType)
  ) {
    problems.addIssue({ code: "custom", path: ["propertyType"], message: "validation.invalid" });
  }
}

/** Two boxes the database keeps together: both or neither. */
function together(
  problems: z.RefinementCtx,
  first: [string, number | null | undefined],
  second: [string, number | null | undefined],
  message: string,
): void {
  if ((first[1] == null) !== (second[1] == null)) {
    const path = first[1] == null ? first[0] : second[0];
    problems.addIssue({ code: "custom", path: [path], message });
  }
}

function placeRules(
  value: { latitude?: number | null | undefined; longitude?: number | null | undefined },
  problems: z.RefinementCtx,
): void {
  together(
    problems,
    ["latitude", value.latitude],
    ["longitude", value.longitude],
    "validation.coordinatesTogether",
  );
}

function priceRules(
  value: { areaMinSqft?: number | null | undefined; areaMaxSqft?: number | null | undefined },
  problems: z.RefinementCtx,
): void {
  const { areaMinSqft, areaMaxSqft } = value;
  together(
    problems,
    ["areaMinSqft", areaMinSqft],
    ["areaMaxSqft", areaMaxSqft],
    "validation.required",
  );
  if (areaMinSqft != null && areaMaxSqft != null && areaMinSqft > areaMaxSqft) {
    problems.addIssue({ code: "custom", path: ["areaMaxSqft"], message: "validation.areaRange" });
  }
}

function statusRules(
  value: { reraStatus?: string | undefined; reraNumber?: string | null | undefined },
  problems: z.RefinementCtx,
): void {
  if (
    value.reraStatus === "registered" &&
    value.reraNumber != null &&
    !RERA_NUMBER_PATTERN.test(value.reraNumber)
  ) {
    problems.addIssue({ code: "custom", path: ["reraNumber"], message: "validation.reraFormat" });
  }
}

/** One key per form, so a double press makes one draft. */
const idempotencyKey = z.uuid({ error: "validation.invalid" });

/** The first save: what steps 1 and 2 gave. The admin also names the builder. */
export const createDraftSchema = z
  .object({ builderId: uuid, idempotencyKey, ...typeShape, ...placeShape })
  .superRefine(typeRules)
  .superRefine(placeRules);
export type CreateDraftInput = z.infer<typeof createDraftSchema>;

export const createMyDraftSchema = z
  .object({ idempotencyKey, ...typeShape, ...placeShape })
  .superRefine(typeRules)
  .superRefine(placeRules);
export type CreateMyDraftInput = z.infer<typeof createMyDraftSchema>;

/** Continue, or "Save and exit", on one step of a draft. */
export const saveDraftStepSchema = z.discriminatedUnion("step", [
  z.object({ step: z.literal("type"), projectId: uuid, ...typeShape }).superRefine(typeRules),
  z.object({ step: z.literal("place"), projectId: uuid, ...placeShape }).superRefine(placeRules),
  z.object({ step: z.literal("price"), projectId: uuid, ...priceShape }).superRefine(priceRules),
  z.object({ step: z.literal("status"), projectId: uuid, ...statusShape }).superRefine(statusRules),
  z.object({ step: z.literal("media"), projectId: uuid, ...detailShape }).superRefine(ownFolder),
]);
export type SaveDraftStepInput = z.infer<typeof saveDraftStepSchema>;

/**
 * The Admin step of a draft: the page address, page title, meta description, enquiry form and price trends. Only the
 * admin has an action for it (the builder's flow has no such step). A box that is left out stays as it is; what is
 * given is checked as the long form checks it, so an address is still lower case words and still unique.
 */
export const saveDraftAdminSchema = z.object({
  projectId: uuid,
  slug: fieldShape.slug.optional(),
  seoTitle: fieldShape.seoTitle,
  seoDescription: fieldShape.seoDescription,
  formId,
  priceTrends,
});
export type SaveDraftAdminInput = z.infer<typeof saveDraftAdminSchema>;

export const deleteDraftSchema = z.object({ projectId: uuid });

export const submitProjectSchema = z.object({ projectId: uuid });

/**
 * The strict check of a project before it is sent for approval: the long form's own schema, run over what is stored.
 * The database checks again (`submit_project`).
 */
export const completeProjectSchema = createMyProjectSchema;

/**
 * The pasted text of the AI fill-in (ADR-257): trimmed, long enough to be worth a paid call and not longer than the
 * cap. Nothing else is sent: the model is never told who is asking.
 */
export const fillFromTextSchema = z.object({
  text: z
    .string({ error: "validation.required" })
    .trim()
    .min(FILL_TEXT_MIN, { error: "validation.tooShort" })
    .max(FILL_TEXT_MAX, { error: "validation.tooLong" }),
});
export type FillFromTextInput = z.infer<typeof fillFromTextSchema>;

/**
 * The brochure fill-in's input (ADR-258): only the path of the PDF the browser put in the person's own folder of the
 * temporary bucket. The service checks it is that person's own; the file itself never passes through the action.
 */
export const fillFromPdfSchema = z.object({
  path: z.string({ error: "validation.required" }).trim().min(1).max(200),
  /**
   * The brochure's own words, read in the builder's browser (the smaller copy has no text layer). Optional: a scanned
   * brochure has none. Size-limited here; the service cleans it (`cleanBrochureText`) and the model gets it as data.
   */
  text: z.string().max(FILL_PDF_TEXT_MAX, { error: "validation.tooLong" }).optional(),
});
export type FillFromPdfInput = z.infer<typeof fillFromPdfSchema>;
