import { BUILDER_LOGO_BUCKET, publicStorageUrl } from "@/lib/storage-url";
import type { BuilderView } from "./schemas";

/** The address of a builder's page: `/builders/{id}`. */
export const BUILDERS_PATH = "/builders";

export function builderPath(id: string): string {
  return `${BUILDERS_PATH}/${id}`;
}

/** True for a text the database could hold as a builder's id. */
export function isBuilderId(text: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text);
}

/** Whole years since the year the builder started, or null when it is not given or not in the past. */
export function yearsInBusiness(startedYear: number | null, currentYear: number): number | null {
  if (startedYear === null) return null;
  const years = currentYear - startedYear;
  return years >= 1 ? years : null;
}

/** Only a web address is used as a picture: the uploaded logo first, then the older logo link, else nothing. */
export function builderLogo(
  row: Pick<BuilderView, "logo_path" | "logo_url">,
  supabaseUrl: string,
): string | null {
  if (row.logo_path) return publicStorageUrl(supabaseUrl, BUILDER_LOGO_BUCKET, row.logo_path);
  const link = row.logo_url?.trim();
  return link && /^https:\/\//i.test(link) ? link : null;
}

/** The builder's own website, only when it is an https address (the database checks it too); otherwise nothing. */
export function builderWebsite(row: Pick<BuilderView, "website">): string | null {
  const link = row.website?.trim();
  return link && /^https:\/\/\S+$/i.test(link) ? link : null;
}
