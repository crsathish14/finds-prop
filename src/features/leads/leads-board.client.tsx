"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/patterns/tabs";
import { Heading } from "@/components/ui/heading";
import { Text } from "@/components/ui/text";
import type { CrmFilter, InboxState, SubmissionRange } from "./constants";
import { leadsHref } from "./format";
import { AdFormsPanel, type AdFormActions } from "./ad-forms-panel.client";
import { InboxPanel, type InboxActions } from "./inbox-panel.client";
import { ProjectLeadsPanel, type ProjectLeadsActions } from "./project-leads-panel.client";
import { SubmissionsPanel, type SubmissionsActions } from "./submissions-panel.client";
import type {
  AdFormView,
  FilterOptions,
  InboxPage,
  LeadCounts,
  LeadsPage,
  SubmissionsPage,
} from "./view";

export type LeadsBoardActions = ProjectLeadsActions & {
  loadMoreSubmissions: SubmissionsActions["loadMore"];
  retryDelivery: SubmissionsActions["retry"];
  inbox: InboxActions;
  adForms: AdFormActions;
};

type LeadsBoardProps = {
  counts: LeadCounts;
  actions: LeadsBoardActions;
} & (
  | { tab: "leads"; leads: LeadsPage }
  | {
      tab: "submissions";
      submissions: SubmissionsPage;
      filters: {
        range: SubmissionRange;
        crm: CrmFilter;
        form?: string;
        project?: string;
        source?: string;
      };
      options: FilterOptions;
    }
  | {
      tab: "inbox";
      inbox: InboxPage;
      state: InboxState;
      projects: { id: string; name: string }[];
      visitDateRange: { min: string; max: string };
    }
  | { tab: "forms"; forms: AdFormView[]; projects: { id: string; name: string }[] }
);

const TABS = ["leads", "submissions", "inbox", "forms"] as const;
const isTab = (value: string): value is (typeof TABS)[number] =>
  (TABS as readonly string[]).includes(value);

/**
 * The admin's Leads page (S7-T07, FR-ADM-06): the heading and four tabs, "Project leads", "Form submissions",
 * "Lead inbox" (ADR-229, with the number of leads waiting), each with its number, and "Ad forms" (ADR-229 part B). The tab and its filters are in the
 * address, so the page is read again for them; only the open tab's list is on the page.
 */
export function LeadsBoard(props: LeadsBoardProps) {
  const translate = useTranslations("admin.leads");
  const locale = useLocale();
  const router = useRouter();
  const number = new Intl.NumberFormat(locale === "en" ? "en-IN" : locale);
  const { tab, counts, actions } = props;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Heading as="h1" size="1">
          {translate("title")}
        </Heading>
        <Text tone="muted">{translate("intro")}</Text>
      </div>
      <Tabs
        value={tab}
        onValueChange={(value) => router.push(leadsHref({ tab: isTab(value) ? value : "leads" }))}
      >
        <TabsList aria-label={translate("tabs.label")}>
          <TabsTrigger value="leads" count={number.format(counts.leads)}>
            {translate("tabs.leads")}
          </TabsTrigger>
          <TabsTrigger value="submissions" count={number.format(counts.submissions)}>
            {translate("tabs.submissions")}
          </TabsTrigger>
          <TabsTrigger value="inbox" count={number.format(counts.waiting)}>
            {translate("tabs.inbox")}
          </TabsTrigger>
          <TabsTrigger value="forms">{translate("tabs.forms")}</TabsTrigger>
        </TabsList>
        <TabsContent value={tab} className="flex flex-col gap-4 pt-4">
          {props.tab === "leads" ? (
            <ProjectLeadsPanel
              page={props.leads}
              actions={{ setStatus: actions.setStatus, loadMore: actions.loadMore }}
            />
          ) : props.tab === "submissions" ? (
            <SubmissionsPanel
              page={props.submissions}
              filters={props.filters}
              options={props.options}
              actions={{ loadMore: actions.loadMoreSubmissions, retry: actions.retryDelivery }}
            />
          ) : props.tab === "forms" ? (
            <>
              <Text tone="muted">{translate("adForms.intro")}</Text>
              <AdFormsPanel
                forms={props.forms}
                projects={props.projects}
                actions={actions.adForms}
              />
            </>
          ) : (
            <>
              <Text tone="muted">{translate("inbox.intro")}</Text>
              <InboxPanel
                page={props.inbox}
                state={props.state}
                projects={props.projects}
                visitDateRange={props.visitDateRange}
                actions={actions.inbox}
              />
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
