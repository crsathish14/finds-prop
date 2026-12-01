import type { Metadata } from "next";
import { retryCrmDelivery } from "@/features/crm";
import {
  checkInboxDuplicates,
  deleteAdForm,
  discardInboxLead,
  getAdForms,
  getFilterOptions,
  getInboxPage,
  getLeadCounts,
  getLeadsPage,
  getSubmissionsPage,
  inboxFilterSchema,
  LeadsBoard,
  leadFilterSchema,
  loadMoreInbox,
  loadMoreLeads,
  loadMoreSubmissions,
  saveAdForm,
  saveInboxLead,
  sendInboxLead,
  setLeadStatus,
  submissionFilterSchema,
} from "@/features/leads";
import { visitDateWindow } from "@/features/projects";
import { getTranslate } from "@/features/site";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.leads.metaTitle") };
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The admin's leads page (S7-T07, FR-ADM-06): the leads of every project, with the one thing that can be changed (a
 * lead's state), and the forms people filled in with how each stands with the CRM. The address names the tab and, on
 * the submissions tab, the filters (`?tab=submissions`, `?range=`, `?form=`, `?project=`, `?source=`, `?crm=`); a
 * value that is not valid is dropped. Only the open tab's list is read, with the numbers of both tabs, as the
 * signed-in admin; the role gate in the layout has already sent anyone else away.
 */
export default async function LeadsPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const actions = {
    setStatus: setLeadStatus,
    loadMore: loadMoreLeads,
    loadMoreSubmissions,
    retryDelivery: retryCrmDelivery,
    inbox: {
      save: saveInboxLead,
      send: sendInboxLead,
      discard: discardInboxLead,
      duplicates: checkInboxDuplicates,
      loadMore: loadMoreInbox,
    },
    adForms: { save: saveAdForm, remove: deleteAdForm },
  };

  // The Ad forms tab (ADR-229 part B): every Meta or Google lead form linked to a project.
  if (first(params.tab) === "forms") {
    const [counts, forms, options] = await Promise.all([
      getLeadCounts(),
      getAdForms(),
      getFilterOptions(),
    ]);
    return (
      <LeadsBoard
        tab="forms"
        counts={counts}
        actions={actions}
        forms={forms}
        projects={options.projects}
      />
    );
  }

  // The Lead inbox (ADR-229): the state is in the address (`?tab=inbox&state=sent`); Waiting by default.
  if (first(params.tab) === "inbox") {
    const filters = inboxFilterSchema.parse(params);
    const [counts, inbox, options] = await Promise.all([
      getLeadCounts(),
      getInboxPage(filters),
      getFilterOptions(),
    ]);
    return (
      <LeadsBoard
        tab="inbox"
        counts={counts}
        actions={actions}
        inbox={inbox}
        state={filters.state}
        projects={options.projects}
        visitDateRange={visitDateWindow(new Date())}
      />
    );
  }

  if (first(params.tab) === "submissions") {
    const filters = submissionFilterSchema.parse(params);
    const [counts, submissions, options] = await Promise.all([
      getLeadCounts(),
      getSubmissionsPage(filters),
      getFilterOptions(),
    ]);
    return (
      <LeadsBoard
        tab="submissions"
        counts={counts}
        actions={actions}
        submissions={submissions}
        filters={{
          range: filters.range,
          crm: filters.crm,
          ...(filters.form ? { form: filters.form } : {}),
          ...(filters.project ? { project: filters.project } : {}),
          ...(filters.source ? { source: filters.source } : {}),
        }}
        options={options}
      />
    );
  }

  const [counts, leads] = await Promise.all([
    getLeadCounts(),
    getLeadsPage(leadFilterSchema.parse({}), { withSource: true }),
  ]);
  return <LeadsBoard tab="leads" counts={counts} actions={actions} leads={leads} />;
}
