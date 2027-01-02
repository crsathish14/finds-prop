import { z } from "zod";

/**
 * What the projects pages read from the database, checked as it comes in. The columns are the ones
 * visitors are granted (never the moderation columns or the form link), and only the ones a page
 * draws. A row that does not fit is an error, not "not found": a page must not tell a visitor that a
 * project that exists is gone.
 */

export const PROJECT_STATUSES = ["new_launch", "under_construction", "ready_to_move"] as const;

/** A status this site does not know is no status (the card then draws no tag). */
const statusSchema = z.enum(PROJECT_STATUSES).nullable().catch(null);

/** What the one price means, and whether a commercial project is for sale or rent (ADR-148). A value this site does not know is none. */
export const PRICE_TYPES = [
  "per_sqft",
  "basic",
  "all_inclusive",
  "rent_per_month",
  "rent_per_sqft_month",
] as const;
export const OFFER_TYPES = ["sale", "rent"] as const;
/** New project or resale, for a project for sale (ADR-275). */
export const SALE_TYPES = ["new", "resale"] as const;
export const PROPERTY_TYPES = [
  "apartment",
  "villa",
  "plot",
  "vacant_land",
  "flat",
  "office",
  "co_working",
] as const;

/** What a plot is and what kind of villa it is (ADR-160); a value this site does not know is none. */
export const PLOT_STATUSES = ["investment", "ready_to_build"] as const;
export const VILLA_TYPES = ["duplex", "row_house", "individual"] as const;
const plotStatusSchema = z.enum(PLOT_STATUSES).nullable().catch(null);
const villaTypeSchema = z.enum(VILLA_TYPES).nullable().catch(null);

const priceTypeSchema = z.enum(PRICE_TYPES).nullable().catch(null);
const offerTypeSchema = z.enum(OFFER_TYPES).nullable().catch(null);
// Optional, so a read from a database without the column yet still fits.
const saleTypeSchema = z.enum(SALE_TYPES).nullish().catch(null);
const propertyTypeSchema = z.enum(PROPERTY_TYPES).nullable().catch(null);

const developerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
});

/**
 * The columns the list reads. `builders!inner` keeps only projects whose builder is active (an
 * inactive builder is not visible to visitors at all, BR-94), and gives the developer's name.
 */
export const PROJECT_LIST_COLUMNS =
  "slug, name, project_status, offer_type, price, price_type, bhk_options, locality, images, featured, builders!inner(id, name)";

export const projectListRowSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1),
  project_status: statusSchema,
  offer_type: offerTypeSchema,
  sale_type: saleTypeSchema,
  price: z.number().nonnegative().nullable(),
  price_type: priceTypeSchema,
  bhk_options: z.array(z.number().int()),
  locality: z.string().min(1),
  images: z.array(z.string()),
  featured: z.boolean(),
  builders: developerSchema,
});

export type ProjectListRow = z.infer<typeof projectListRowSchema>;

/** The columns the project page reads from `projects`. */
export const PROJECT_COLUMNS =
  "id, slug, name, project_status, property_type, plot_status, villa_type, extra_fields, offer_type, price, price_type, security_deposit, maintenance_per_month, area_min_sqft, area_max_sqft, bhk_options, land_area_acres, total_units, possession_date, contact_phone, locality, city, advantages, nearby, rera_applicable, rera_status, rera_number, rera_not_applicable_reason, description, specifications, amenities, images, floor_plans, videos, brochure_path, seo_title, seo_description, featured, builders!inner(id, name)";

export const projectRowSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  project_status: statusSchema,
  property_type: propertyTypeSchema,
  plot_status: plotStatusSchema,
  villa_type: villaTypeSchema,
  extra_fields: z.record(z.string(), z.string()).nullish().catch(null),
  offer_type: offerTypeSchema,
  sale_type: saleTypeSchema,
  price: z.number().nonnegative().nullable(),
  price_type: priceTypeSchema,
  // ADR-214: a project for rent may give these; a read without them is none.
  security_deposit: z.number().int().positive().nullish().catch(null),
  maintenance_per_month: z.number().int().positive().nullish().catch(null),
  area_min_sqft: z.number().nonnegative().nullable(),
  area_max_sqft: z.number().nonnegative().nullable(),
  bhk_options: z.array(z.number().int()),
  land_area_acres: z.number().nonnegative().nullable(),
  total_units: z.number().int().nonnegative().nullable(),
  possession_date: z.string().nullable(),
  contact_phone: z.string().nullable(),
  locality: z.string().min(1),
  // ADR-244: the city's name, for the page's Meta event; a read from before 20261212150000 has none.
  city: z.string().min(1).nullish().catch(null),
  advantages: z.array(z.string()),
  nearby: z.array(z.string()),
  rera_status: z.enum(["registered", "applied", "not_applicable"]),
  rera_number: z.string().nullable(),
  rera_not_applicable_reason: z.string().nullable(),
  description: z.string().nullable(),
  specifications: z.string().nullable(),
  amenities: z.array(z.string()),
  images: z.array(z.string()),
  floor_plans: z.array(z.string()),
  videos: z.array(z.string()),
  brochure_path: z.string().nullable(),
  seo_title: z.string().nullable(),
  seo_description: z.string().nullable(),
  featured: z.boolean(),
  builders: developerSchema,
});

export type ProjectRow = z.infer<typeof projectRowSchema>;

/** The columns read from `project_units`. */
export const UNIT_COLUMNS =
  "unit_number, floor_number, bhk, area_sqft, facing, price, status, floor_plan_path";

export const UNIT_STATUSES = ["available", "hold", "sold", "blocked"] as const;

export const unitRowSchema = z.object({
  unit_number: z.string().min(1),
  floor_number: z.number().int().nullable(),
  bhk: z.number().int().nullable(),
  area_sqft: z.number().nonnegative().nullable(),
  facing: z.string().nullable(),
  price: z.number().nonnegative().nullable(),
  status: z.enum(UNIT_STATUSES),
  floor_plan_path: z.string().nullable(),
});

export type UnitRow = z.infer<typeof unitRowSchema>;

/** The columns read from `project_price_trends`. */
export const TREND_COLUMNS = "month, price_per_sqft";

export const trendRowSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  price_per_sqft: z.number().int().positive(),
});

export type TrendRow = z.infer<typeof trendRowSchema>;
