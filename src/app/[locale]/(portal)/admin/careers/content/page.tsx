import type { Metadata } from "next";
import { CAREERS_PAGE_LIMITS, getTranslate } from "@/features/site";
import { ADMIN_CAREERS_PATH } from "@/features/careers";
import { CareersForm, getCareersContentPage, saveCareersPage } from "@/features/site-content";

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.siteContent.careers.metaTitle") };
}

/**
 * The admin's Careers page content (WEB-BL-022, ADR-273): every sentence and the picture of the public `/careers` page,
 * opened from the "Page content" button of the Careers admin page. It opens on what is saved (or the starting words where
 * nothing is saved), read as the signed-in admin and never cached; the role gate in the layout has already sent anyone
 * else away. The form is given a key made from what it opens with, so after a save it starts over from the saved values.
 */
export default async function AdminCareersContentPage() {
  const { initial, saved } = await getCareersContentPage();
  return (
    <CareersForm
      key={JSON.stringify(initial)}
      initial={initial}
      saved={saved}
      limits={CAREERS_PAGE_LIMITS}
      save={saveCareersPage}
      backHref={ADMIN_CAREERS_PATH}
    />
  );
}
