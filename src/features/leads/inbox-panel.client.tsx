"use client";

import { Plus, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  LeadInboxForm,
  type LeadInboxFormField,
  type LeadInboxFormValues,
} from "@/components/domain/lead-inbox-form";
import { LeadInboxTable, type LeadInboxRow } from "@/components/domain/lead-inbox-table";
import { Alert } from "@/components/patterns/alert";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { EmptyState } from "@/components/patterns/empty-state";
import { FormField } from "@/components/patterns/form-field";
import { ManagerDrawer } from "@/components/patterns/manager-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { failureText, fieldErrorText, type Translator } from "@/i18n/failure-text";
import { formatDate, formatTime } from "@/lib/format";
import { notify } from "@/lib/notify";
import type { ActionFailure, ActionResult } from "@/types/action";
import {
  DISCARD_REASONS,
  INBOX_KINDS,
  INBOX_SOURCES,
  INBOX_STATES,
  type DiscardReason,
  type InboxState,
} from "./constants";
import { KIND_KEYS, leadsHref, phoneParts, REASON_KEYS, SOURCE_KEYS, sourceKey } from "./format";
import type {
  DiscardInboxLeadInput,
  InboxDuplicatesInput,
  InboxFilters,
  SendInboxLeadInput,
} from "./schemas";
import type { InboxDuplicates, InboxLeadView, InboxPage } from "./view";

/** What the drawer sends: the typed values as text, the lead being corrected (if any) and the drawer's fresh key. */
export type InboxSaveInput = LeadInboxFormValues & { id?: string; idempotencyKey: string };

export type InboxActions = {
  save: (input: InboxSaveInput) => Promise<ActionResult<{ inboxId: string }>>;
  send: (input: SendInboxLeadInput) => Promise<ActionResult<{ inboxId: string; leadId: string }>>;
  discard: (input: DiscardInboxLeadInput) => Promise<ActionResult<{ inboxId: string }>>;
  duplicates: (input: InboxDuplicatesInput) => Promise<ActionResult<InboxDuplicates>>;
  loadMore: (input: InboxFilters) => Promise<ActionResult<InboxPage>>;
};

const KIND_TONES = { enquiry: "info", site_visit: "featured", brochure: "neutral" } as const;

const FORM_ID = "lead-inbox-form";

const EMPTY_VALUES: LeadInboxFormValues = {
  projectId: "",
  kind: "enquiry",
  visitDate: "",
  name: "",
  phone: "",
  email: "",
  message: "",
  source: "meta_ad",
  campaign: "",
};

const isFormField = (field: string): field is LeadInboxFormField => field in EMPTY_VALUES;

const isState = (value: string): value is InboxState =>
  (INBOX_STATES as readonly string[]).includes(value);

const isReason = (value: string): value is DiscardReason =>
  (DISCARD_REASONS as readonly string[]).includes(value);

const valuesOf = (lead: InboxLeadView): LeadInboxFormValues => ({
  projectId: lead.projectId ?? "",
  kind: lead.kind,
  visitDate: lead.visitDate ?? "",
  name: lead.name ?? "",
  phone: lead.phone ?? "",
  email: lead.email ?? "",
  message: lead.message ?? "",
  source: lead.source,
  campaign: lead.campaign ?? "",
});

/**
 * The "Lead inbox" tab (ADR-229): leads the admin typed in, and later leads from Meta and Google, wait here until the
 * admin sends them to the project's builder. The state (Waiting, Sent, Discarded, Test) is in the address. Add lead
 * and Edit open the drawer; saving a new lead first checks for the same phone on the same project and, when there is
 * one, says so and asks again (it never blocks). Send asks which builder it goes to; Discard asks why. After each
 * change the page is read again, so what is shown is the server's.
 */
export function InboxPanel({
  page,
  state,
  projects,
  visitDateRange,
  actions,
}: {
  page: InboxPage;
  state: InboxState;
  projects: { id: string; name: string }[];
  visitDateRange: { min: string; max: string };
  actions: InboxActions;
}) {
  const translate = useTranslations("admin.leads.inbox");
  const everything = useTranslations() as unknown as Translator;
  const locale = useLocale();
  const router = useRouter();

  const [more, setMore] = useState<InboxLeadView[]>([]);
  const [laterCursor, setLaterCursor] = useState<string | null>(null);
  const [loadedMore, setLoadedMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<InboxLeadView | null>(null);
  const [values, setValues] = useState<LeadInboxFormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Partial<Record<LeadInboxFormField, string>>>({});
  const [key, setKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [duplicate, setDuplicate] = useState<InboxDuplicates | null>(null);

  const [sending, setSending] = useState<InboxLeadView | null>(null);
  const [sendPending, setSendPending] = useState(false);
  const [discarding, setDiscarding] = useState<InboxLeadView | null>(null);
  const [reason, setReason] = useState<DiscardReason>("spam");
  const [discardPending, setDiscardPending] = useState(false);

  // A page read again starts the list over from its first leads.
  const [seen, setSeen] = useState(page);
  if (seen !== page) {
    setSeen(page);
    setMore([]);
    setLaterCursor(null);
    setLoadedMore(false);
  }

  const leads = [...page.leads, ...more];
  const nextCursor = loadedMore ? laterCursor : page.nextCursor;
  const dash = everything("admin.leads.dash");
  const when = (iso: string) => `${formatDate(locale, iso, "medium")}, ${formatTime(locale, iso)}`;
  const sourceWord = (source: InboxLeadView["source"]) =>
    everything(`admin.leads.sources.${SOURCE_KEYS[source]}`);

  const openAdd = () => {
    setEditing(null);
    setValues(EMPTY_VALUES);
    setErrors({});
    setDuplicate(null);
    setKey(crypto.randomUUID());
    setDrawerOpen(true);
  };

  const openEdit = (lead: InboxLeadView) => {
    setEditing(lead);
    setValues(valuesOf(lead));
    setErrors({});
    setDuplicate(null);
    setKey(crypto.randomUUID());
    setDrawerOpen(true);
  };

  const change = (field: LeadInboxFormField, value: string) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([name]) => name !== field)),
    );
    // A different project or number is a different question: the warning is asked again.
    if (field === "projectId" || field === "phone") setDuplicate(null);
  };

  /** Puts a failure's field messages on their boxes; true when at least one box got one. */
  const showFieldErrors = (failure: ActionFailure): boolean => {
    const next: Partial<Record<LeadInboxFormField, string>> = {};
    for (const [field, problems] of Object.entries(failure.fieldErrors ?? {})) {
      const first = problems[0];
      if (first && isFormField(field)) next[field] = fieldErrorText(everything, first);
    }
    setErrors(next);
    return Object.keys(next).length > 0;
  };

  /** Asks whether the number is already a lead for the project; true when there is something to say. */
  const foundDuplicate = async (): Promise<boolean> => {
    if (duplicate !== null || values.projectId === "" || values.phone.trim() === "") return false;
    const result = await actions.duplicates({
      projectId: values.projectId,
      phone: values.phone,
      ...(editing ? { excludeId: editing.id } : {}),
    });
    // A failed check never stops the save: it is a warning, not a rule.
    if (!result.ok) return false;
    if (result.data.lastLeadAt === null && result.data.waiting === 0) return false;
    setDuplicate(result.data);
    return true;
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      if (await foundDuplicate()) return;
      const result = await actions.save({
        ...values,
        ...(editing ? { id: editing.id } : {}),
        idempotencyKey: key,
      });
      if (!result.ok) {
        if (result.code === "CONFLICT" || result.code === "NOT_FOUND") {
          notify.error(translate("toast.changed"));
          setDrawerOpen(false);
          router.refresh();
          return;
        }
        if (result.code === "VALIDATION" && showFieldErrors(result)) return;
        notify.error(failureText(everything, result));
        return;
      }
      notify.success(translate(editing ? "toast.edited" : "toast.saved"));
      setDrawerOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const askSend = (lead: InboxLeadView) => {
    if (lead.projectId === null) {
      notify.error(translate("toast.needsProject"));
      openEdit(lead);
      return;
    }
    setSending(lead);
  };

  const send = async () => {
    if (!sending || sendPending) return;
    setSendPending(true);
    try {
      const result = await actions.send({ id: sending.id });
      if (!result.ok) {
        if (result.code === "VALIDATION") {
          notify.error(translate("toast.needsProject"));
          const lead = sending;
          setSending(null);
          openEdit(lead);
          return;
        }
        notify.error(
          result.code === "CONFLICT" || result.code === "NOT_FOUND"
            ? translate("toast.changed")
            : failureText(everything, result),
        );
        setSending(null);
        router.refresh();
        return;
      }
      notify.success(translate("toast.sent"));
      setSending(null);
      router.refresh();
    } finally {
      setSendPending(false);
    }
  };

  const discard = async () => {
    if (!discarding || discardPending) return;
    setDiscardPending(true);
    try {
      const result = await actions.discard({ id: discarding.id, reason });
      if (!result.ok) {
        notify.error(
          result.code === "CONFLICT" || result.code === "NOT_FOUND"
            ? translate("toast.changed")
            : failureText(everything, result),
        );
      } else {
        notify.success(translate("toast.discarded"));
      }
      setDiscarding(null);
      router.refresh();
    } finally {
      setDiscardPending(false);
    }
  };

  const showMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    const result = await actions.loadMore({ state, after: nextCursor });
    setLoadingMore(false);
    if (!result.ok) {
      notify.error(everything("admin.leads.showMore.failed"));
      return;
    }
    setMore((previous) => [...previous, ...result.data.leads]);
    setLaterCursor(result.data.nextCursor);
    setLoadedMore(true);
  };

  const statusOf = (lead: InboxLeadView) => {
    if (lead.state === "sent" && lead.sentAt) {
      return translate("sentOn", { date: formatDate(locale, lead.sentAt, "medium") });
    }
    if (lead.state === "discarded" && lead.discardReason) {
      return translate("discardedFor", {
        reason: everything(`admin.leads.inbox.reasons.${REASON_KEYS[lead.discardReason]}`),
      });
    }
    return everything(`admin.leads.inbox.states.${lead.state}`);
  };

  const rowOf = (lead: InboxLeadView): LeadInboxRow => ({
    id: lead.id,
    received: when(lead.createdAt),
    name: lead.name ?? translate("noName"),
    phone: lead.phone ? phoneParts(lead.phone) : null,
    project: lead.projectName ?? translate("noProject"),
    type: (
      <Badge tone={KIND_TONES[lead.kind]}>
        {everything(`admin.leads.kinds.${KIND_KEYS[lead.kind]}`)}
      </Badge>
    ),
    source: (
      <>
        <span>
          {lead.origin === "manual"
            ? sourceWord(lead.source)
            : everything(`admin.leads.sources.${sourceKey(lead.source, true)}`)}
        </span>
        {lead.formId ? (
          <small className="text-caption text-muted">
            {translate("formLabel", { form: lead.formId })}
          </small>
        ) : null}
        {lead.campaign ? <small className="text-caption text-muted">{lead.campaign}</small> : null}
      </>
    ),
    status: statusOf(lead),
    ...(lead.state === "waiting"
      ? {
          actions: {
            edit: { label: translate("edit"), onClick: () => openEdit(lead) },
            send: {
              label: translate("send"),
              onClick: () => askSend(lead),
              pending: sendPending && sending?.id === lead.id,
            },
            discard: {
              label: translate("discard"),
              onClick: () => {
                setReason("spam");
                setDiscarding(lead);
              },
            },
          },
        }
      : {}),
    actionsFor: lead.name ?? lead.phone ?? lead.id,
  });

  const duplicateNotice = duplicate ? (
    <Alert tone="warning" title={translate("duplicate.title")}>
      {[
        duplicate.lastLeadAt
          ? translate("duplicate.recent", {
              date: formatDate(locale, duplicate.lastLeadAt, "medium"),
            })
          : null,
        duplicate.waiting > 0 ? translate("duplicate.waiting", { count: duplicate.waiting }) : null,
      ]
        .filter(Boolean)
        .join(" ")}
    </Alert>
  ) : null;

  const sendingProject = sending?.projectName ?? "";

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <FormField label={translate("show")} className="w-full max-w-xs">
          <Select
            value={state}
            onChange={(event) => {
              const next = event.target.value;
              if (isState(next)) router.push(leadsHref({ tab: "inbox", state: next }));
            }}
          >
            {INBOX_STATES.map((choice) => (
              <option key={choice} value={choice}>
                {everything(`admin.leads.inbox.states.${choice}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <Button
          type="button"
          variant="primary"
          iconStart={<Icon icon={Plus} size="sm" />}
          onClick={openAdd}
        >
          {translate("add")}
        </Button>
      </div>
      {leads.length === 0 ? (
        <EmptyState
          title={everything(`admin.leads.inbox.empty.${state}.title`)}
          description={everything(`admin.leads.inbox.empty.${state}.text`)}
        />
      ) : (
        <LeadInboxTable
          caption={translate("table.caption")}
          columns={{
            received: translate("table.received"),
            name: translate("table.name"),
            phone: translate("table.phone"),
            project: translate("table.project"),
            type: translate("table.type"),
            source: translate("table.source"),
            status: translate("table.status"),
            actions: translate("table.actions"),
          }}
          rows={leads.map(rowOf)}
          noPhone={dash}
          countText={translate("count", { shown: leads.length, total: page.total })}
          note={translate("note")}
        />
      )}
      {nextCursor ? (
        <div className="flex justify-center">
          <Button type="button" variant="secondary" loading={loadingMore} onClick={showMore}>
            {translate("showMore")}
          </Button>
        </div>
      ) : null}
      <ManagerDrawer
        open={drawerOpen}
        onOpenChange={(open) => (saving ? undefined : setDrawerOpen(open))}
        title={translate(editing ? "form.editTitle" : "form.addTitle")}
        description={translate("form.description")}
        closeLabel={everything("admin.leads.close")}
        cancelLabel={translate("form.cancel")}
        submitLabel={translate(duplicate ? "form.saveAnyway" : "form.save")}
        formId={FORM_ID}
        pending={saving}
      >
        <LeadInboxForm
          id={FORM_ID}
          values={values}
          errors={errors}
          onChange={change}
          onSubmit={() => void save()}
          disabled={saving}
          notice={duplicateNotice}
          visitDateRange={visitDateRange}
          sourceLocked={editing !== null && editing.origin !== "manual"}
          words={{
            project: translate("form.project"),
            kind: translate("form.kind"),
            visitDate: translate("form.visitDate"),
            name: translate("form.name"),
            phone: translate("form.phone"),
            phoneHint: translate("form.phoneHint"),
            email: translate("form.email"),
            message: translate("form.message"),
            messageHint: translate("form.messageHint"),
            source: translate("form.source"),
            campaign: translate("form.campaign"),
            campaignHint: translate("form.campaignHint"),
            optional: translate("form.optional"),
            chooseProject: translate("form.chooseProject"),
            projectOptions: projects.map((project) => ({ value: project.id, label: project.name })),
            kindOptions: INBOX_KINDS.map((kind) => ({
              value: kind,
              label: everything(`admin.leads.kinds.${KIND_KEYS[kind]}`),
            })),
            sourceOptions: INBOX_SOURCES.map((source) => ({
              value: source,
              label: sourceWord(source),
            })),
          }}
        />
      </ManagerDrawer>
      <ConfirmDialog
        open={sending !== null}
        onOpenChange={(open) => (open || sendPending ? undefined : setSending(null))}
        tone="info"
        icon={<Icon icon={Send} />}
        title={
          sending?.builderName
            ? translate("sendDialog.title", { builder: sending.builderName })
            : translate("sendDialog.titleNoBuilder")
        }
        description={translate("sendDialog.text", { project: sendingProject })}
        confirmLabel={translate("sendDialog.confirm")}
        cancelLabel={translate("sendDialog.cancel")}
        onConfirm={() => void send()}
        loading={sendPending}
      />
      <ConfirmDialog
        open={discarding !== null}
        onOpenChange={(open) => (open || discardPending ? undefined : setDiscarding(null))}
        tone="warning"
        title={translate("discardDialog.title")}
        description={translate("discardDialog.text")}
        confirmLabel={translate("discardDialog.confirm")}
        cancelLabel={translate("discardDialog.cancel")}
        onConfirm={() => void discard()}
        loading={discardPending}
      >
        <FormField label={translate("discardDialog.reason")}>
          <Select
            value={reason}
            onChange={(event) => {
              if (isReason(event.target.value)) setReason(event.target.value);
            }}
          >
            {DISCARD_REASONS.map((choice) => (
              <option key={choice} value={choice}>
                {everything(`admin.leads.inbox.reasons.${REASON_KEYS[choice]}`)}
              </option>
            ))}
          </Select>
        </FormField>
      </ConfirmDialog>
    </div>
  );
}
