"use client";

import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ProjectDraftsCard, type ProjectDraftItem } from "@/components/domain/project-drafts-card";
import { ProjectsManager, type ProjectRow } from "@/components/domain/projects-manager";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { StatusBadge } from "@/components/patterns/status-badge";
import { Badge } from "@/components/ui/badge";
import { failureText, type Translator } from "@/i18n/failure-text";
import { formatDate, formatPrice, type Translate } from "@/lib/format";
import { notify } from "@/lib/notify";
import { publicEnv } from "@/lib/public-env";
import type { ActionResult } from "@/types/action";
import { DRAFT_SOON_DAYS, draftDaysLeft } from "./draft-age";
import { publicMediaUrl } from "./form";
import { useWizardWords } from "./wizard-words.client";
import type { ProjectListRow } from "./view";

type BuilderProjectsProps = {
  rows: ProjectListRow[];
  /** Deletes one of the builder's drafts; the page hands the action over. */
  deleteDraft: (input: { projectId: string }) => Promise<ActionResult<unknown>>;
  /** The address of the storage service, for the covers; defaults to the project's own. */
  mediaBaseUrl?: string;
};

type Tab = "all" | "pending" | "approved" | "rejected" | "draft";

const TABS: Tab[] = ["all", "pending", "approved", "rejected", "draft"];

/** The states a project's badge can show; anything else the database might hold is shown as Pending. */
const STATES = ["draft", "pending", "approved", "rejected"] as const;
type State = (typeof STATES)[number];
const stateOf = (moderation: string): State =>
  (STATES as readonly string[]).includes(moderation) ? (moderation as State) : "pending";

/** The words that say what the one price means ("{price} per sq ft"); a price type this page does not know is shown without them. */
const PRICE_TYPE_KEYS: Record<string, string> = {
  per_sqft: "domain.projectCard.priceType.perSqft",
  basic: "domain.projectCard.priceType.basic",
  all_inclusive: "domain.projectCard.priceType.allInclusive",
  rent_per_month: "domain.projectCard.priceType.rentPerMonth",
  rent_per_sqft_month: "domain.projectCard.priceType.rentPerSqftMonth",
};

/**
 * The builder's Projects page (S7-T03, FR-BLD-02): the projects list in builder mode, for the builder's own projects. It
 * filters what it was given by status and by a search of the name and place in the browser (a builder's own list is
 * small), and every button is a link: Edit, and View live for a project that is approved and published. A builder
 * cannot approve, reject, publish, feature or delete (the database refuses it too), so none of those is offered.
 */
export function BuilderProjects({
  rows,
  deleteDraft,
  mediaBaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL,
}: BuilderProjectsProps) {
  const translate = useTranslations("builderPortal.projects");
  const everything = useTranslations() as unknown as Translate;
  const messages = useTranslations() as unknown as Translator;
  const words = useWizardWords();
  const locale = useLocale();
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [now] = useState(() => Date.now());
  const [asking, setAsking] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  // A draft has not been sent: it is listed under Drafts, and in the card on top of All, never among the sent projects.
  const drafts = rows.filter((row) => stateOf(row.moderation) === "draft");
  const sent = rows.filter((row) => stateOf(row.moderation) !== "draft");

  const count = (state: Tab) =>
    state === "all"
      ? sent.length
      : state === "draft"
        ? drafts.length
        : sent.filter((row) => stateOf(row.moderation) === state).length;

  const tabWords: Record<Tab, string> = {
    all: translate("tabs.all"),
    pending: translate("tabs.pending"),
    approved: translate("tabs.approved"),
    rejected: translate("tabs.rejected"),
    draft: translate("tabs.draft"),
  };

  const priceText = (row: ProjectListRow): string => {
    if (row.price === null) return translate("noPrice");
    const amount = formatPrice(everything, locale, row.price);
    const key = row.priceType === null ? undefined : PRICE_TYPE_KEYS[row.priceType];
    return key === undefined ? amount : everything(key, { price: amount });
  };

  const removeDraft = async (projectId: string) => {
    setDeleting(projectId);
    try {
      const result = await deleteDraft({ projectId });
      if (!result.ok) {
        notify.error(failureText(messages, result));
        return;
      }
      notify.success(words.toast.deleted.title, { description: words.toast.deleted.text });
      router.refresh();
    } finally {
      setDeleting(null);
      setAsking(null);
    }
  };

  /** Under the name of a draft: "Residential · Apartment · Navalur, Chennai". */
  const draftMeta = (row: ProjectListRow): string =>
    [
      row.projectType ? words.options.projectType[row.projectType as "residential"] : undefined,
      row.propertyType ? words.options.propertyType[row.propertyType] : undefined,
      [row.locality, row.city].filter((part) => part.trim() !== "").join(", "),
    ]
      .filter((part): part is string => typeof part === "string" && part !== "")
      .join(" · ");

  const draftName = (row: ProjectListRow): string => row.name.trim() || words.drafts.untitled;

  const needle = query.trim().toLowerCase();
  const shown = (tab === "draft" ? drafts : sent).filter(
    (row) =>
      (tab === "all" || stateOf(row.moderation) === tab) &&
      (needle === "" ||
        row.name.toLowerCase().includes(needle) ||
        row.locality.toLowerCase().includes(needle)),
  );

  const toRow = (row: ProjectListRow): ProjectRow => {
    const state = stateOf(row.moderation);
    if (state === "draft") {
      return {
        id: row.id,
        name: draftName(row),
        place: draftMeta(row),
        cover: null,
        priceRange: priceText(row),
        status: <StatusBadge kind="project" status="draft" />,
        actions: [
          {
            id: "continue",
            label: words.drafts.continue,
            forName: draftName(row),
            tone: "secondary",
            icon: "edit",
            href: `/builder/projects/${row.id}`,
          },
          {
            id: "delete",
            label: words.buttons.deleteDraft,
            forName: draftName(row),
            tone: "danger-outline",
            pending: deleting === row.id,
            onClick: () => setAsking({ id: row.id, name: draftName(row) }),
          },
        ],
      };
    }
    const live = state === "approved" && row.published;
    return {
      id: row.id,
      name: row.name,
      place: row.locality,
      cover: row.cover
        ? {
            src: publicMediaUrl(mediaBaseUrl, row.cover),
            alt: translate("coverAlt", { name: row.name }),
          }
        : null,
      priceRange: priceText(row),
      status: (
        <>
          <StatusBadge kind="project" status={state} />
          {state === "approved" ? (
            <Badge tone={row.published ? "info" : "outline"}>
              {row.published ? translate("badges.published") : translate("badges.unpublished")}
            </Badge>
          ) : null}
          {row.featured ? <Badge tone="info">{translate("badges.featured")}</Badge> : null}
        </>
      ),
      actions: [
        {
          id: "edit",
          label: translate("actions.edit"),
          forName: row.name,
          tone: "secondary",
          icon: "edit",
          href: `/builder/projects/${row.id}`,
        },
        ...(live
          ? [
              {
                id: "live",
                label: translate("actions.viewLive"),
                forName: row.name,
                tone: "ghost" as const,
                icon: "external" as const,
                href: `/projects/${row.slug}`,
              },
            ]
          : []),
      ],
    };
  };

  const draftItems: ProjectDraftItem[] = drafts.map((row) => {
    const left = draftDaysLeft(row.updatedAt, now);
    return {
      id: row.id,
      name: draftName(row),
      meta: draftMeta(row),
      saved: words.drafts.saved(formatDate(locale, row.updatedAt, "medium")),
      daysLeft: words.drafts.daysLeft(left),
      soon: left <= DRAFT_SOON_DAYS,
      continueHref: `/builder/projects/${row.id}`,
      continueText: words.drafts.continue,
      continueFor: draftName(row),
      deleteText: words.buttons.deleteDraft,
      deleteFor: draftName(row),
      onDelete: () => setAsking({ id: row.id, name: draftName(row) }),
      pending: deleting === row.id,
    };
  });

  return (
    <>
      <ProjectsManager
        mode="builder"
        title={translate("title")}
        intro={translate("intro")}
        addLabel={translate("add")}
        addHref="/builder/projects/new"
        tabs={TABS.map((value) => ({ value, label: tabWords[value], count: count(value) }))}
        tab={tab}
        onTabChange={(value) => setTab(TABS.includes(value as Tab) ? (value as Tab) : "all")}
        tabsLabel={translate("tabsLabel")}
        search={{
          value: query,
          onChange: setQuery,
          label: translate("search"),
          placeholder: translate("search"),
        }}
        columns={{
          project: translate("columns.project"),
          builder: translate("columns.builder"),
          priceRange: translate("columns.priceRange"),
          status: translate("columns.status"),
          actions: translate("columns.actions"),
        }}
        caption={translate("caption")}
        rows={shown.map(toRow)}
        countText={translate("count", { count: shown.length })}
        reapproval={{ title: translate("reapproval.title"), text: translate("reapproval.text") }}
        {...(tab === "all" && draftItems.length > 0
          ? {
              notice: (
                <ProjectDraftsCard
                  heading={words.drafts.heading}
                  intro={words.drafts.intro}
                  items={draftItems}
                  note={<p className="text-small text-muted">{words.drafts.limit}</p>}
                />
              ),
            }
          : {})}
        empty={
          tab === "draft" && drafts.length === 0
            ? { title: words.drafts.emptyTitle, text: words.drafts.emptyText }
            : rows.length === 0
              ? { title: translate("empty.title"), text: translate("empty.text") }
              : { title: translate("noMatch.title"), text: translate("noMatch.text") }
        }
      />
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => {
          if (!open) setAsking(null);
        }}
        title={words.deleteDraft.title}
        description={words.deleteDraft.text(asking?.name ?? "")}
        confirmLabel={words.deleteDraft.confirm}
        cancelLabel={words.deleteDraft.cancel}
        loading={deleting !== null}
        onConfirm={() => {
          if (asking) void removeDraft(asking.id);
        }}
      />
    </>
  );
}
