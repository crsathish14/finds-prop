import type { Metadata } from "next";
import { pageMetadata } from "@/features/seo";
import type { CareersPageContent } from "@/features/site";
import type { Translate } from "@/lib/format";
import { jobPath, jobsHref, type PublicJobParams } from "./page-params";
import type { JobDetailView } from "./view";

/**
 * The Careers list's title, description and canonical address (ADR-143, FR-PUB-18). A department, a place, a mode, a
 * type or a later page is its own page with its own address; a page found by free words is never indexed (its links
 * are still followed), so a search engine keeps the lists that mean something and not every word anyone typed. The
 * title and description are the admin's (WEB-BL-022); a box left empty falls back to the message catalogue's, because a
 * page with no title or description is worse for a search engine than the standard one.
 */
export function careersListMetadata(
  translate: Translate,
  params: PublicJobParams,
  content: Pick<CareersPageContent, "metaTitle" | "metaDescription"> = {},
): Metadata {
  const base = pageMetadata({
    title: content.metaTitle ?? translate("careers.page.metaTitle"),
    description: content.metaDescription ?? translate("careers.page.metaDescription"),
    path: jobsHref({
      department: params.department,
      location: params.location,
      mode: params.mode,
      type: params.type,
      page: params.page,
    }),
    siteName: translate("meta.title"),
  });
  return params.query === "" ? base : { ...base, robots: { index: false, follow: true } };
}

/** A job's title, description (its summary) and canonical address. */
export function jobMetadata(translate: Translate, job: JobDetailView): Metadata {
  return pageMetadata({
    title: job.title,
    description: job.summary,
    path: jobPath(job.slug),
    siteName: translate("meta.title"),
  });
}
