import type { Metadata } from "next";
import { getSearchLinksPage, SearchLinksForm, saveSearchLinks } from "@/features/site-content";
import { getTranslate } from "@/features/site";

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.siteContent.searchLinks.metaTitle") };
}

/**
 * The admin's Search links page (ADR-268): the tabs, headings and links of the block above the footer, and the pages it
 * shows on. It opens on what is saved, read as the signed-in admin and never cached; the role gate in the layout has
 * already sent anyone else away.
 */
export default async function SearchLinksPage() {
  const { initial } = await getSearchLinksPage();
  return <SearchLinksForm key={JSON.stringify(initial)} initial={initial} save={saveSearchLinks} />;
}
