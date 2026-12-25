"use client";

/**
 * SearchLinkTabs: the tabs and link lists of the search link block (ADR-268), the one client leaf of the block.
 * Purpose: switch between the admin's tabs and fold long lists on phones, while every link of every tab stays in the
 *   page's HTML (an unselected tab's panel and a folded list are hidden with CSS and the `hidden` attribute only, never
 *   left out). Owner: design system. See SearchLinkBlock for the props and the sizes.
 * Props: tabs ({ id, name, groups: { heading, links: { label, href, external?, newTabLabel? }[] }[] }[]), words
 *   ({ seeMore, seeLess }, already translated), tabsLabel (names the tab list, already translated).
 * Colours: the footer's on-dark tokens (selected tab on-dark with a teal underline, unselected tab on-dark-muted,
 *   headings on-dark, links on-dark at 90%); the focus ring comes from the `on-dark` ancestor (ADR-269).
 * Accessibility: role tablist with tab and tabpanel; the selected tab has aria-selected and is the only one in the Tab
 *   order (roving tabindex); Left and Right arrows move between tabs, Home and End jump to the first and last; a tab
 *   opens as it takes focus. Each panel is named by its tab. The See more button has aria-expanded and is 44 px tall.
 * Responsive: on phones a heading's links sit in two columns and fold to the first 8 behind See more; from 768 px every
 *   link is shown, the headings sit side by side (2, then 4 equal columns from 1024 px) and each list is one column
 *   of 28 px rows on precise pointers (44 px otherwise).
 * States: first tab selected at start; folded, open.
 * Dependencies: Button, Link, cn. Tests: search-link-block.test.tsx; Design Lab "Navigation" (Search link block).
 * UX reference: ds-navigation, footer, tabs; the approved changes are recorded in ADR-268 and ADR-269.
 */
import { useState, type KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { cn } from "@/lib/cn";

type SearchLinkItem = { label: string; href: string; external?: boolean; newTabLabel?: string };
type SearchLinkGroup = { heading: string; links: SearchLinkItem[] };
type SearchLinkTab = { id: string; name: string; groups: SearchLinkGroup[] };
type SearchLinkWords = { seeMore: string; seeLess: string };

/** The ids that tie a tab to its panel. */
const tabIdOf = (id: string) => [id, "tab"].join("-");
const panelIdOf = (id: string) => [id, "panel"].join("-");

/** On a phone a heading with more links than this folds to this many behind "See more". */
const VISIBLE_LINKS_ON_PHONE = 8;

const TAB_STYLES = [
  "relative h-(--size-tab) flex-none rounded-none px-1 text-title-sm font-normal whitespace-nowrap text-on-dark-muted",
  "hover:bg-transparent hover:text-on-dark aria-selected:font-semibold aria-selected:text-on-dark",
  "after:absolute after:inset-x-0 after:bottom-0 after:h-0.75 after:content-[''] aria-selected:after:bg-on-dark-accent",
].join(" ");

const LINK_STYLES =
  "inline-flex min-h-11 items-center text-small font-normal text-on-dark/90 no-underline hover:text-on-dark hover:underline hover:underline-offset-4 md:pointer-fine:min-h-7";

function SearchLinkItemView({ link }: { link: SearchLinkItem }) {
  return link.external && link.newTabLabel ? (
    <Link href={link.href} external newTabLabel={link.newTabLabel} className={LINK_STYLES}>
      {link.label}
    </Link>
  ) : (
    <Link href={link.href} className={LINK_STYLES}>
      {link.label}
    </Link>
  );
}

function SearchLinkList({ group, words }: { group: SearchLinkGroup; words: SearchLinkWords }) {
  const [open, setOpen] = useState(false);
  const foldable = group.links.length > VISIBLE_LINKS_ON_PHONE;
  return (
    <div className="min-w-0">
      <h3 className="mb-1 text-body font-semibold text-on-dark md:mb-2">{group.heading}</h3>
      <ul className="grid grid-cols-2 gap-x-4 md:grid-cols-1">
        {group.links.map((link, index) => (
          <li
            key={`${link.href}|${link.label}`}
            className={cn(
              foldable && !open && index >= VISIBLE_LINKS_ON_PHONE && "hidden md:block",
            )}
          >
            <SearchLinkItemView link={link} />
          </li>
        ))}
      </ul>
      {foldable ? (
        <Button
          type="button"
          variant="ghost"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="h-11 justify-start px-0 text-small font-semibold text-on-dark underline underline-offset-4 hover:bg-transparent hover:no-underline md:hidden"
        >
          {open ? words.seeLess : words.seeMore}
        </Button>
      ) : null}
    </div>
  );
}

function SearchLinkTabs({
  tabs,
  words,
  tabsLabel,
}: {
  tabs: SearchLinkTab[];
  words: SearchLinkWords;
  tabsLabel: string;
}) {
  const [selected, setSelected] = useState(tabs[0]?.id);

  const move = (event: KeyboardEvent, index: number) => {
    const last = tabs.length - 1;
    const target =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (target === null) return;
    event.preventDefault();
    const tab = tabs[target];
    if (!tab) return;
    setSelected(tab.id);
    document.getElementById(tabIdOf(tab.id))?.focus();
  };

  return (
    <div>
      <div
        role="tablist"
        aria-label={tabsLabel}
        className="flex gap-5 overflow-x-auto border-b border-dark-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {tabs.map((tab, index) => (
          <Button
            key={tab.id}
            id={tabIdOf(tab.id)}
            type="button"
            role="tab"
            variant="ghost"
            aria-selected={tab.id === selected}
            aria-controls={panelIdOf(tab.id)}
            tabIndex={tab.id === selected ? 0 : -1}
            onClick={() => setSelected(tab.id)}
            onKeyDown={(event) => move(event, index)}
            className={TAB_STYLES}
          >
            {tab.name}
          </Button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={panelIdOf(tab.id)}
          role="tabpanel"
          aria-labelledby={tabIdOf(tab.id)}
          hidden={tab.id !== selected}
          className="grid gap-x-6 gap-y-4 pt-3 md:grid-cols-2 md:pt-4 lg:grid-cols-4"
        >
          {tab.groups.map((group) => (
            <SearchLinkList key={group.heading} group={group} words={words} />
          ))}
        </div>
      ))}
    </div>
  );
}

export { SearchLinkTabs };
export type { SearchLinkGroup, SearchLinkItem, SearchLinkTab, SearchLinkWords };
