"use client";

import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { ProjectSaveBar } from "@/components/domain/project-save-bar";
import { SiteContentLayout } from "@/components/domain/site-content-layout";
import { Alert } from "@/components/patterns/alert";
import { FormField } from "@/components/patterns/form-field";
import { FormSection } from "@/components/patterns/form-section";
import { LinkListField } from "@/components/patterns/link-list-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/cn";
import {
  SEARCH_LINKS_GROUPS_MAX,
  SEARCH_LINKS_LINKS_MAX,
  SEARCH_LINKS_NAME_MAX,
  SEARCH_LINKS_TABS_MAX,
  SEARCH_LINK_PAGE_KEYS,
} from "./constants";
import type { Problems } from "./form";
import {
  searchLinksPayloadOf,
  searchLinksProblemsOf,
  searchLinksRowsOf,
  type SearchLinksFormValues,
  type SearchLinksGroupRow,
  type SearchLinksRows,
  type SearchLinksTabRow,
} from "./search-links-form";
import {
  useLinkListWords,
  useSaveFlow,
  useScrollToProblems,
  useSiteContentFrame,
  type SaveContent,
} from "./save-flow.client";

export type SearchLinksFormProps = {
  /** Where the boxes start: what is saved (every page ticked and no tabs when nothing is). */
  initial: SearchLinksFormValues;
  /** The save action. */
  save: SaveContent;
};

const NO_PROBLEMS: Problems = {};

/** Moves the item at `index` one place; the list is returned as it was at either end. */
function moved<Item>(list: readonly Item[], index: number, by: -1 | 1): Item[] {
  const next = [...list];
  const target = index + by;
  const one = next[index];
  const other = next[target];
  if (one === undefined || other === undefined) return next;
  next[index] = other;
  next[target] = one;
  return next;
}

/**
 * The admin's Search links page (ADR-268): the tabs, headings and links of the block above the footer, and the pages it
 * shows on (all ticked at the start). It works like the Footer page: it keeps what is typed, sends it to the save action,
 * shows the server's problems on their boxes, and Discard puts the boxes back to what was loaded. A tab or heading with
 * no links is allowed and is simply not shown to visitors; with no tabs there is no block.
 */
export function SearchLinksForm({ initial, save }: SearchLinksFormProps) {
  const translate = useTranslations("admin.siteContent");
  const frame = useSiteContentFrame("searchLinks");
  const linkWords = useLinkListWords();
  const flow = useSaveFlow(save, {
    title: translate("searchLinks.saved.title"),
    text: translate("searchLinks.saved.text"),
  });
  const [rows, setRows] = useState<SearchLinksRows>(() => searchLinksRowsOf(initial));
  const [problems, setProblems] = useState<Problems>(NO_PROBLEMS);
  const alertAt = useScrollToProblems(problems);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (flow.saving) return;
    setProblems(await flow.submit(searchLinksPayloadOf(rows)));
  };

  const found = searchLinksProblemsOf(problems, rows.tabs);
  const count = Object.keys(problems).length;
  const disabled = flow.saving;
  const setTabs = (tabs: SearchLinksTabRow[]) => setRows({ ...rows, tabs });
  const changeTab = (id: string, patch: Partial<Omit<SearchLinksTabRow, "id">>) =>
    setTabs(rows.tabs.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)));
  const changeGroup = (
    tabId: string,
    groupId: string,
    patch: Partial<Omit<SearchLinksGroupRow, "id">>,
  ) =>
    setTabs(
      rows.tabs.map((tab) =>
        tab.id === tabId
          ? {
              ...tab,
              groups: tab.groups.map((group) =>
                group.id === groupId ? { ...group, ...patch } : group,
              ),
            }
          : tab,
      ),
    );
  const togglePage = (page: (typeof SEARCH_LINK_PAGE_KEYS)[number], on: boolean) =>
    setRows({
      ...rows,
      pages: SEARCH_LINK_PAGE_KEYS.filter((key) => (key === page ? on : rows.pages.includes(key))),
    });
  const tabsFull = rows.tabs.length >= SEARCH_LINKS_TABS_MAX;
  const pageNames: Record<(typeof SEARCH_LINK_PAGE_KEYS)[number], string> = {
    home: translate("searchLinks.pages.home"),
    project: translate("searchLinks.pages.project"),
    property: translate("searchLinks.pages.property"),
    propertyList: translate("searchLinks.pages.propertyList"),
    projectList: translate("searchLinks.pages.projectList"),
    blog: translate("searchLinks.pages.blog"),
    builder: translate("searchLinks.pages.builder"),
    agent: translate("searchLinks.pages.agent"),
  };

  return (
    <form onSubmit={submit} noValidate>
      <SiteContentLayout
        title={translate("searchLinks.title")}
        description={translate("searchLinks.description")}
        tabs={frame.tabs}
        tabsLabel={frame.tabsLabel}
        previewLabel={frame.previewLabel}
        preview={
          <div aria-hidden="true" className="flex flex-col gap-3 text-small text-muted">
            {rows.tabs.length === 0 ? <p>{translate("searchLinks.nothing")}</p> : null}
            {rows.tabs.map((tab) => (
              <div key={tab.id}>
                <p className="font-bold text-ink">{tab.name.trim() || "…"}</p>
                {tab.groups.map((group) => (
                  <p key={group.id}>
                    {group.heading.trim() || "…"} ({group.links.length})
                  </p>
                ))}
              </div>
            ))}
          </div>
        }
        top={
          count > 0 ? (
            <div ref={alertAt} tabIndex={-1}>
              <Alert tone="danger" title={translate("problems.title", { count })}>
                {translate("problems.text")}
              </Alert>
            </div>
          ) : null
        }
        footer={
          <ProjectSaveBar
            note={frame.saveNote}
            words={frame.saveWords}
            saving={flow.saving}
            onCancel={() => {
              setRows(searchLinksRowsOf(initial));
              setProblems(NO_PROBLEMS);
            }}
          />
        }
      >
        <div className="flex flex-col gap-6">
          <FormSection
            id="search-links-pages"
            title={translate("searchLinks.pages.title")}
            description={translate("searchLinks.pages.text")}
          >
            <div className="grid gap-3 md:grid-cols-2">
              {SEARCH_LINK_PAGE_KEYS.map((page) => (
                <Label key={page} className="flex min-h-11 items-center gap-3 font-medium">
                  <Checkbox
                    checked={rows.pages.includes(page)}
                    disabled={disabled}
                    onCheckedChange={(checked) => togglePage(page, checked === true)}
                  />
                  {pageNames[page]}
                </Label>
              ))}
            </div>
          </FormSection>
          <FormSection
            id="search-links-tabs"
            title={translate("searchLinks.tabs.title")}
            description={translate("searchLinks.tabs.text")}
          >
            {rows.tabs.map((tab, tabIndex) => {
              const place = tabIndex + 1;
              const name = tab.name.trim() || `${translate("searchLinks.tabs.name")} ${place}`;
              const tabFound = found[tab.id] ?? {};
              const groupsFull = tab.groups.length >= SEARCH_LINKS_GROUPS_MAX;
              return (
                <div
                  key={tab.id}
                  data-slot="search-links-tab"
                  className="flex min-w-0 flex-col gap-4 rounded-lg border border-line p-3 md:p-4"
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <FormField
                      label={`${translate("searchLinks.tabs.name")} ${place}`}
                      className="min-w-0 flex-1"
                      {...(tabFound.name ? { error: tabFound.name } : {})}
                    >
                      <Input
                        value={tab.name}
                        disabled={disabled}
                        maxLength={SEARCH_LINKS_NAME_MAX}
                        autoComplete="off"
                        onChange={(event) => changeTab(tab.id, { name: event.target.value })}
                      />
                    </FormField>
                    <div className="flex shrink-0 pt-8">
                      <IconButton
                        aria-label={`${linkWords.moveUp}: ${name}`}
                        disabled={disabled || tabIndex === 0}
                        onClick={() => setTabs(moved(rows.tabs, tabIndex, -1))}
                      >
                        <Icon icon={ChevronUp} />
                      </IconButton>
                      <IconButton
                        aria-label={`${linkWords.moveDown}: ${name}`}
                        disabled={disabled || tabIndex === rows.tabs.length - 1}
                        onClick={() => setTabs(moved(rows.tabs, tabIndex, 1))}
                      >
                        <Icon icon={ChevronDown} />
                      </IconButton>
                      <IconButton
                        aria-label={`${translate("searchLinks.tabs.remove")}: ${name}`}
                        disabled={disabled}
                        onClick={() => setTabs(rows.tabs.filter((one) => one.id !== tab.id))}
                      >
                        <Icon icon={Trash2} />
                      </IconButton>
                    </div>
                  </div>
                  {tab.groups.map((group, groupIndex) => {
                    const groupName =
                      group.heading.trim() ||
                      `${translate("footer.groups.heading")} ${groupIndex + 1}`;
                    const groupFound = tabFound.groups?.[group.id] ?? {};
                    return (
                      <div
                        key={group.id}
                        data-slot="search-links-group"
                        className={cn(
                          "flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-canvas-sunken p-3",
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-2">
                          <FormField
                            label={`${translate("footer.groups.heading")} ${groupIndex + 1}`}
                            className="min-w-0 flex-1"
                            {...(groupFound.heading ? { error: groupFound.heading } : {})}
                          >
                            <Input
                              value={group.heading}
                              disabled={disabled}
                              maxLength={SEARCH_LINKS_NAME_MAX}
                              autoComplete="off"
                              onChange={(event) =>
                                changeGroup(tab.id, group.id, { heading: event.target.value })
                              }
                            />
                          </FormField>
                          <div className="flex shrink-0 pt-8">
                            <IconButton
                              aria-label={`${linkWords.moveUp}: ${groupName}`}
                              disabled={disabled || groupIndex === 0}
                              onClick={() =>
                                changeTab(tab.id, { groups: moved(tab.groups, groupIndex, -1) })
                              }
                            >
                              <Icon icon={ChevronUp} />
                            </IconButton>
                            <IconButton
                              aria-label={`${linkWords.moveDown}: ${groupName}`}
                              disabled={disabled || groupIndex === tab.groups.length - 1}
                              onClick={() =>
                                changeTab(tab.id, { groups: moved(tab.groups, groupIndex, 1) })
                              }
                            >
                              <Icon icon={ChevronDown} />
                            </IconButton>
                            <IconButton
                              aria-label={`${translate("footer.groups.remove")}: ${groupName}`}
                              disabled={disabled}
                              onClick={() =>
                                changeTab(tab.id, {
                                  groups: tab.groups.filter((one) => one.id !== group.id),
                                })
                              }
                            >
                              <Icon icon={Trash2} />
                            </IconButton>
                          </div>
                        </div>
                        <LinkListField
                          title={`${name}: ${groupName}`}
                          links={group.links}
                          onChange={(links) => changeGroup(tab.id, group.id, { links })}
                          max={SEARCH_LINKS_LINKS_MAX}
                          {...(groupFound.links ? { errors: groupFound.links } : {})}
                          disabled={disabled}
                          words={linkWords}
                        />
                      </div>
                    );
                  })}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={disabled || groupsFull}
                      iconStart={<Icon icon={Plus} size="sm" />}
                      onClick={() =>
                        changeTab(tab.id, {
                          groups: [
                            ...tab.groups,
                            { id: globalThis.crypto.randomUUID(), heading: "", links: [] },
                          ],
                        })
                      }
                    >
                      {translate("footer.groups.add")}
                    </Button>
                    <p className="flex items-center gap-3 text-caption text-muted">
                      {groupsFull ? <span>{translate("searchLinks.groups.full")}</span> : null}
                      <span>
                        {tab.groups.length} / {SEARCH_LINKS_GROUPS_MAX}
                      </span>
                    </p>
                  </div>
                </div>
              );
            })}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={disabled || tabsFull}
                iconStart={<Icon icon={Plus} size="sm" />}
                onClick={() =>
                  setTabs([
                    ...rows.tabs,
                    { id: globalThis.crypto.randomUUID(), name: "", groups: [] },
                  ])
                }
              >
                {translate("searchLinks.tabs.add")}
              </Button>
              <p className="flex items-center gap-3 text-caption text-muted">
                {tabsFull ? <span>{translate("searchLinks.tabs.full")}</span> : null}
                <span>
                  {rows.tabs.length} / {SEARCH_LINKS_TABS_MAX}
                </span>
              </p>
            </div>
          </FormSection>
        </div>
      </SiteContentLayout>
    </form>
  );
}
