import type { SearchLinkPage, SiteSettings } from "@/features/site";
import { SEARCH_LINK_PAGE_KEYS } from "./constants";
import {
  linkProblemsOf,
  linkRowsOf,
  type FormLink,
  type LinkRowProblems,
  type LinkRowValue,
  type Problems,
} from "./form";

/**
 * What the Search links page does with the values, apart from the screen so it can be tested alone (ADR-268): where the
 * boxes start (what is saved; every page ticked and no tabs when nothing is), the payload a save sends, and the server's
 * problems put on the boxes they belong to. Pure: no server code, so a client island may import it.
 */

export interface SearchLinksFormGroup {
  heading: string;
  links: FormLink[];
}

export interface SearchLinksFormTab {
  name: string;
  groups: SearchLinksFormGroup[];
}

export interface SearchLinksFormValues {
  pages: SearchLinkPage[];
  tabs: SearchLinksFormTab[];
}

/** The rows the editor keeps: numbered ids so the page and the browser agree before the first click. */
export interface SearchLinksGroupRow {
  id: string;
  heading: string;
  links: LinkRowValue[];
}

export interface SearchLinksTabRow {
  id: string;
  name: string;
  groups: SearchLinksGroupRow[];
}

export interface SearchLinksRows {
  pages: SearchLinkPage[];
  tabs: SearchLinksTabRow[];
}

/** The saved block as the form starts: the saved pages (all ticked when never saved) and the saved tabs. */
export function searchLinksFormOf(
  saved: SiteSettings["footer_search_links"],
): SearchLinksFormValues {
  return {
    pages: SEARCH_LINK_PAGE_KEYS.filter((page) =>
      (saved.pages ?? SEARCH_LINK_PAGE_KEYS).includes(page),
    ),
    tabs: saved.tabs.map((tab) => ({
      name: tab.name,
      groups: tab.groups.map((group) => ({
        heading: group.heading,
        links: group.links.map((link) => ({ label: link.label, href: link.href })),
      })),
    })),
  };
}

export function searchLinksRowsOf(values: SearchLinksFormValues): SearchLinksRows {
  return {
    pages: [...values.pages],
    tabs: values.tabs.map((tab, tabIndex) => ({
      id: `tab-${tabIndex + 1}`,
      name: tab.name,
      groups: tab.groups.map((group, groupIndex) => ({
        id: `tab-${tabIndex + 1}-group-${groupIndex + 1}`,
        heading: group.heading,
        links: linkRowsOf(group.links, `tab-${tabIndex + 1}-group-${groupIndex + 1}-link`),
      })),
    })),
  };
}

/** What the save sends: the rows without their ids. */
export function searchLinksPayloadOf(rows: SearchLinksRows): Record<string, unknown> {
  return {
    pages: rows.pages,
    tabs: rows.tabs.map((tab) => ({
      name: tab.name,
      groups: tab.groups.map((group) => ({
        heading: group.heading,
        links: group.links.map((link) => ({ label: link.label, href: link.href })),
      })),
    })),
  };
}

export interface SearchLinksGroupProblems {
  heading?: string;
  links?: Record<string, LinkRowProblems>;
}

export interface SearchLinksTabProblems {
  name?: string;
  groups?: Record<string, SearchLinksGroupProblems>;
}

/** The problems of the server (by path, such as "tabs.0.groups.1.links.2.href") put on the tab, heading or link row they belong to. */
export function searchLinksProblemsOf(
  problems: Problems,
  tabs: readonly SearchLinksTabRow[],
): Record<string, SearchLinksTabProblems> {
  const found: Record<string, SearchLinksTabProblems> = {};
  tabs.forEach((tab, tabIndex) => {
    const name = problems[`tabs.${tabIndex}.name`];
    const groups: Record<string, SearchLinksGroupProblems> = {};
    tab.groups.forEach((group, groupIndex) => {
      const heading = problems[`tabs.${tabIndex}.groups.${groupIndex}.heading`];
      const links = linkProblemsOf(
        `tabs\\.${tabIndex}\\.groups\\.${groupIndex}\\.links`,
        problems,
        group.links,
      );
      if (heading || Object.keys(links).length > 0) {
        groups[group.id] = {
          ...(heading ? { heading } : {}),
          ...(Object.keys(links).length > 0 ? { links } : {}),
        };
      }
    });
    if (name || Object.keys(groups).length > 0) {
      found[tab.id] = {
        ...(name ? { name } : {}),
        ...(Object.keys(groups).length > 0 ? { groups } : {}),
      };
    }
  });
  return found;
}
