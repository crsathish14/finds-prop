import type { Translate } from "@/lib/format";
import { isRouteEnabled, type FooterLinkModel, type ModuleSwitches } from "./chrome";
import type { FeatureFlags } from "./flags";
import { SEARCH_LINK_PAGES, type SearchLinkPage, type SiteSettings } from "./schemas";

/**
 * What the search link block shows (ADR-268), worked out from the saved `footer_search_links` setting. Pure: no
 * cookies and no database, so the rules are tested alone and the block is part of a page's static shell.
 * A link is left out when it is blank or points at a switched-off page or module (as in the footer); a heading with no
 * links is left out; a tab with no headings is left out; with no tabs left there is no block (null).
 * It is never made from anything but what the super admin typed: no link or project name is generated.
 */

export type SearchLinksGroupModel = { heading: string; links: FooterLinkModel[] };
export type SearchLinksTabModel = { id: string; name: string; groups: SearchLinksGroupModel[] };
export type SearchLinksModel = { tabs: SearchLinksTabModel[] };

const ALL_MODULES_ON: ModuleSwitches = { blog: true, faq: true, careers: true };

export function buildSearchLinks(
  saved: SiteSettings["footer_search_links"],
  page: SearchLinkPage,
  flags: FeatureFlags,
  translate: Translate,
  modules: ModuleSwitches = ALL_MODULES_ON,
): SearchLinksModel | null {
  // Absent means "never saved": every page is ticked. A saved empty list means none.
  if (!(saved.pages ?? SEARCH_LINK_PAGES).includes(page)) return null;
  const toModel = (link: { label: string; href: string }): FooterLinkModel =>
    link.href.startsWith("/")
      ? { label: link.label, href: link.href }
      : {
          label: link.label,
          href: link.href,
          external: true,
          newTabLabel: translate("common.opensInNewTab"),
        };
  const tabs = saved.tabs.flatMap((tab, index) => {
    const name = tab.name.trim();
    const groups = tab.groups
      .map((group) => ({
        heading: group.heading.trim(),
        links: group.links
          .filter(
            (link) =>
              link.label.trim() !== "" &&
              link.href.trim() !== "" &&
              isRouteEnabled(link.href, flags, modules),
          )
          .map(toModel),
      }))
      .filter((group) => group.heading !== "" && group.links.length > 0);
    return name === "" || groups.length === 0
      ? []
      : [{ id: `search-links-${index + 1}`, name, groups }];
  });
  return tabs.length === 0 ? null : { tabs };
}
