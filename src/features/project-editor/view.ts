import { RERA_STATUSES, type ReraStatus } from "./constants";
/** A month of the price trends as the form shows it: "2026-10" and the price per square foot. */
export interface TrendView {
  month: string;
  pricePerSqft: number;
}

/** One project as the edit form opens it (S7-T02): every box, the media, where it stands and who owns it. */
export interface ProjectEditView {
  id: string;
  name: string;
  slug: string;
  builderId: string;
  projectType: string | null;
  propertyType: string | null;
  projectStatus: string | null;
  /** Sale or rent; a commercial project always has one, a residential one may (ADR-214: empty is for sale). */
  offerType: string | null;
  /** New project or resale (ADR-275); empty for rent, and for a sale project sent before it was asked. */
  saleType: string | null;
  plotStatus: string | null;
  villaType: string | null;
  /** The answers to the extra boxes, by box id (ADR-168). */
  extraFields: Record<string, string>;
  price: number | null;
  priceType: string | null;
  /** Whole rupees; a project for rent only (ADR-214). */
  securityDeposit: number | null;
  maintenancePerMonth: number | null;
  /** The area range in square feet: a plot and every commercial project. */
  areaMinSqft: number | null;
  areaMaxSqft: number | null;
  bhkOptions: number[];
  landAreaAcres: number | null;
  /** Towers or blocks, and floors above the ground floor (ADR-233); null when not given. */
  towerCount: number | null;
  floorCount: number | null;
  /** yyyy-mm-dd, the first day of the month */
  possessionDate: string | null;
  contactPhone: string | null;
  city: string;
  locality: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  advantages: string[];
  nearby: string[];
  reraStatus: ReraStatus;
  /** The day the builder applied, yyyy-mm-dd; only for `applied`. */
  reraAppliedOn: string | null;
  reraNumber: string | null;
  /** Public, like the number: why a project that is not under RERA is not. */
  reraNotApplicableReason: string | null;
  description: string | null;
  specifications: string | null;
  amenities: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  images: string[];
  floorPlans: string[];
  elevations: string[];
  plotImages: string[];
  videos: string[];
  brochure: string | null;
  /** The form the admin chose for the project page; none means the standard one. */
  formId: string | null;
  moderation: string;
  published: boolean;
  featured: boolean;
  rejectionReason: string | null;
  trends: TrendView[];
}

/** The builders the admin can give a project to. */
export interface BuilderOption {
  id: string;
  name: string;
  active: boolean;
}

/** The forms the admin can choose for a project page. */
export interface FormOption {
  id: string;
  name: string;
}

/** What `admin_projects()` and `my_projects()` return for a project. */
export interface ProjectDbRow {
  id: string;
  name: string;
  slug: string;
  builder_id: string;
  project_type: string | null;
  property_type: string | null;
  project_status: string | null;
  offer_type: string | null;
  sale_type?: string | null;
  plot_status: string | null;
  villa_type: string | null;
  extra_fields?: unknown;
  price: number | null;
  price_type: string | null;
  security_deposit?: number | null;
  maintenance_per_month?: number | null;
  area_min_sqft: number | string | null;
  area_max_sqft: number | string | null;
  bhk_options: number[];
  land_area_acres: number | string | null;
  tower_count?: number | null;
  floor_count?: number | null;
  possession_date: string | null;
  contact_phone: string | null;
  updated_at: string;
  city: string;
  locality: string;
  address: string | null;
  latitude: number | string | null;
  longitude: number | string | null;
  advantages: string[];
  nearby: string[];
  rera_applicable: boolean;
  rera_status: string;
  rera_applied_on?: string | null;
  rera_number: string | null;
  rera_not_applicable_reason: string | null;
  description: string | null;
  specifications: string | null;
  amenities: string[];
  seo_title: string | null;
  seo_description: string | null;
  images: string[];
  floor_plans: string[];
  elevations: string[];
  plot_images: string[];
  videos: string[];
  brochure_path: string | null;
  form_id: string | null;
  moderation: string;
  published: boolean;
  featured: boolean;
  rejection_reason: string | null;
}

/** The stored state; anything unknown opens as "not applicable", as a new project does. */
const reraStatusOf = (value: string): ReraStatus =>
  RERA_STATUSES.find((status) => status === value) ?? "not_applicable";

/** The stored answers to the extra boxes: only text values count, anything else is ignored (ADR-168). */
export function extraFieldsOf(value: unknown): Record<string, string> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
  const answers: Record<string, string> = {};
  for (const [id, typed] of Object.entries(value)) {
    if (typeof typed === "string") answers[id] = typed;
  }
  return answers;
}

/** A numeric column may arrive as text; a value that is not a number is none. */
const asNumber = (value: number | string | null): number | null => {
  if (value === null) return null;
  const converted = typeof value === "number" ? value : Number(value);
  return Number.isFinite(converted) ? converted : null;
};

/** Pure: a project row and its price trends as the edit form opens them. The months are "yyyy-mm". */
export function toProjectEditView(
  row: ProjectDbRow,
  trends: { month: string; price_per_sqft: number }[],
): ProjectEditView {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    builderId: row.builder_id,
    projectType: row.project_type,
    propertyType: row.property_type,
    projectStatus: row.project_status,
    offerType: row.offer_type,
    saleType: row.sale_type ?? null,
    plotStatus: row.plot_status,
    villaType: row.villa_type,
    extraFields: extraFieldsOf(row.extra_fields),
    price: row.price,
    priceType: row.price_type,
    securityDeposit: row.security_deposit ?? null,
    maintenancePerMonth: row.maintenance_per_month ?? null,
    areaMinSqft: asNumber(row.area_min_sqft),
    areaMaxSqft: asNumber(row.area_max_sqft),
    bhkOptions: row.bhk_options,
    landAreaAcres: asNumber(row.land_area_acres),
    towerCount: row.tower_count ?? null,
    floorCount: row.floor_count ?? null,
    possessionDate: row.possession_date,
    contactPhone: row.contact_phone,
    city: row.city,
    locality: row.locality,
    address: row.address,
    latitude: asNumber(row.latitude),
    longitude: asNumber(row.longitude),
    advantages: row.advantages,
    nearby: row.nearby,
    reraStatus: reraStatusOf(row.rera_status),
    reraAppliedOn: row.rera_applied_on ?? null,
    reraNumber: row.rera_number,
    reraNotApplicableReason: row.rera_not_applicable_reason,
    description: row.description,
    specifications: row.specifications,
    amenities: row.amenities,
    seoTitle: row.seo_title,
    seoDescription: row.seo_description,
    images: row.images,
    floorPlans: row.floor_plans,
    elevations: row.elevations,
    plotImages: row.plot_images,
    videos: row.videos,
    brochure: row.brochure_path,
    formId: row.form_id,
    moderation: row.moderation,
    published: row.published,
    featured: row.featured,
    rejectionReason: row.rejection_reason,
    trends: trends
      .map((trend) => ({ month: trend.month.slice(0, 7), pricePerSqft: trend.price_per_sqft }))
      .sort((first, second) => first.month.localeCompare(second.month)),
  };
}

/** One project as the builder's list shows it (S7-T03): the name and place, the price and what it means, where it stands and a cover. */
export interface ProjectListRow {
  id: string;
  name: string;
  slug: string;
  locality: string;
  city: string;
  projectType: string | null;
  propertyType: string | null;
  price: number | null;
  priceType: string | null;
  /** When it was last saved (an ISO time): a draft is kept for three months from here (ADR-252). */
  updatedAt: string;
  /** The first image's path in the media bucket, or none. */
  cover: string | null;
  moderation: string;
  published: boolean;
  featured: boolean;
}

/** The columns the list reads from `my_projects()`. */
export type ProjectListDbRow = Pick<
  ProjectDbRow,
  | "id"
  | "name"
  | "slug"
  | "locality"
  | "city"
  | "project_type"
  | "property_type"
  | "updated_at"
  | "price"
  | "price_type"
  | "images"
  | "moderation"
  | "published"
  | "featured"
>;

/** Pure: a project row as the list shows it. */
export function toProjectListRow(row: ProjectListDbRow): ProjectListRow {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    locality: row.locality,
    city: row.city,
    projectType: row.project_type,
    propertyType: row.property_type,
    price: row.price,
    priceType: row.price_type,
    updatedAt: row.updated_at,
    cover: row.images[0] ?? null,
    moderation: row.moderation,
    published: row.published,
    featured: row.featured,
  };
}
