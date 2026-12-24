import { SearchLinkBlock } from "@/components/layout/search-link-block";
import { buildSearchLinks } from "./search-links";
import { getFeatureFlags } from "./flags";
import { getSiteSettings } from "./queries";
import { getTranslate } from "./translator";
import type { SearchLinkPage } from "./schemas";

/**
 * The search link block of a public page (ADR-268): the tabs, headings and links the super admin typed, just above the
 * footer, on the pages they ticked. Nothing is drawn for a page that is not ticked or when no tab has anything to show.
 * It reads only the cached site content, the flags and the message catalogue (no cookies, no headers), so a static
 * page stays static; it is the same for guests and signed-in visitors.
 */
export async function SearchLinks({ page }: { page: SearchLinkPage }) {
  const translate = await getTranslate();
  const settings = await getSiteSettings();
  const model = buildSearchLinks(
    settings.footer_search_links,
    page,
    getFeatureFlags(),
    translate,
    settings.content_modules,
  );
  if (!model) return null;
  return (
    <SearchLinkBlock
      tabs={model.tabs}
      label={translate("site.searchLinks.label")}
      words={{
        seeMore: translate("site.footer.seeMore"),
        seeLess: translate("site.footer.seeLess"),
      }}
    />
  );
}
