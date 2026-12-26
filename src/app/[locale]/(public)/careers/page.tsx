import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  CareersListScreen,
  careersListMetadata,
  getCareersDuties,
  getCareersPage,
  parsePublicJobParams,
} from "@/features/careers";
import {
  getSiteSettings,
  getTranslate,
  requireContentModule,
  resolveCareersPage,
} from "@/features/site";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  const [raw, translate, settings] = await Promise.all([
    searchParams,
    getTranslate(),
    getSiteSettings(),
  ]);
  return careersListMetadata(
    translate,
    parsePublicJobParams(raw),
    resolveCareersPage(settings.careers_page),
  );
}

/**
 * The public Careers page (ADR-143, WEB-BL-022): the banner, how we work, the open jobs and how to apply on the first
 * page, and the jobs alone on a later page or a filtered list. The words and the picture come from the site content (the
 * admin's), the jobs from the Careers reads. Everything a visitor chooses lives in the address
 * (`?q=&department=&location=&mode=&type=&page=`). When the Careers module is switched off in the admin the page answers
 * the normal not-found page, and so does a page number past the last one. Reading the address makes the page dynamic,
 * so `loading.tsx` stands in while it is on its way; a list without free words is read through the cache under the
 * `careers` tag, which every admin change refreshes, and a search is never cached.
 */
export default async function CareersPage({ searchParams }: PageProps) {
  await requireContentModule("careers");
  const params = parsePublicJobParams(await searchParams);
  const [data, settings] = await Promise.all([getCareersPage(params), getSiteSettings()]);
  if (params.page > data.list.pageCount) notFound();
  const duties = await getCareersDuties(data, params);
  return (
    <main id="main" className="flex-1">
      <CareersListScreen
        data={data}
        params={params}
        content={resolveCareersPage(settings.careers_page)}
        duties={duties}
      />
    </main>
  );
}
