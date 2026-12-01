"use client";

import { useState, type ReactNode } from "react";
import {
  LeadInboxForm,
  type LeadInboxFormValues,
  type LeadInboxFormWords,
} from "@/components/domain/lead-inbox-form";
import { LeadInboxTable, type LeadInboxRow } from "@/components/domain/lead-inbox-table";
import { Alert } from "@/components/patterns/alert";
import { Badge } from "@/components/ui/badge";
import { Specimen, Stage } from "../frame";

/**
 * The Lead inbox parts in their states (ADR-229): Plain English text; nothing here goes anywhere. The words are those
 * of `admin.leads.inbox` in en.json, which the owner approves with this change.
 */

const NOTHING = () => undefined;

/* ── LeadInboxForm ───────────────────────────────────────────────── */

const WORDS: LeadInboxFormWords = {
  project: "Project",
  kind: "Type",
  visitDate: "Visit date",
  name: "Name",
  phone: "Phone",
  phoneHint: "A 10-digit mobile number.",
  email: "Email",
  message: "Message",
  messageHint: "The builder sees this message. Do not mention ads here.",
  source: "Source",
  campaign: "Campaign",
  campaignHint: "Only admins see the source and campaign.",
  optional: "(optional)",
  chooseProject: "Choose a project",
  projectOptions: [
    { value: "kadal-vista", label: "Kadal Vista" },
    { value: "cauvery-nest", label: "Cauvery Nest" },
    { value: "marina-palms", label: "Marina Palms" },
  ],
  kindOptions: [
    { value: "enquiry", label: "Enquiry" },
    { value: "site_visit", label: "Site visit" },
    { value: "brochure", label: "Brochure" },
  ],
  sourceOptions: [
    { value: "meta_ad", label: "Meta ad" },
    { value: "google_ad", label: "Google ad" },
    { value: "phone_call", label: "Phone call" },
    { value: "whatsapp", label: "WhatsApp" },
    { value: "walk_in", label: "Walk-in" },
    { value: "other", label: "Other" },
  ],
};

const EMPTY: LeadInboxFormValues = {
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

const FILLED: LeadInboxFormValues = {
  projectId: "kadal-vista",
  kind: "site_visit",
  visitDate: "2026-12-14",
  name: "Ravi Kumar",
  phone: "98765 43210",
  email: "ravi.kumar@example.com",
  message: "Wants a 3 BHK on a higher floor. Free on Sunday morning.",
  source: "meta_ad",
  campaign: "Kadal Vista – December",
};

function LiveForm({
  initial,
  errors,
  disabled,
  notice,
  sourceLocked,
}: {
  initial: LeadInboxFormValues;
  errors?: Partial<Record<keyof LeadInboxFormValues, string>>;
  disabled?: boolean;
  notice?: ReactNode;
  sourceLocked?: boolean;
}) {
  const [values, setValues] = useState(initial);
  return (
    <LeadInboxForm
      id={`lab-lead-inbox-form-${initial.name || "empty"}`}
      values={values}
      {...(errors ? { errors } : {})}
      {...(disabled ? { disabled } : {})}
      {...(notice ? { notice } : {})}
      {...(sourceLocked ? { sourceLocked } : {})}
      visitDateRange={{ min: "2026-12-01", max: "2027-12-01" }}
      onChange={(field, value) => setValues((previous) => ({ ...previous, [field]: value }))}
      onSubmit={NOTHING}
      words={WORDS}
    />
  );
}

function Card({ children }: { children: ReactNode }) {
  return (
    <div className="w-full max-w-135 rounded-xl border border-line bg-surface p-6">{children}</div>
  );
}

export function LeadInboxFormDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Specimen label="Add lead: empty">
        <Card>
          <LiveForm initial={EMPTY} />
        </Card>
      </Specimen>
      <Specimen label="A site visit from a Meta ad, filled in, with the warning that the number may already be a lead">
        <Card>
          <LiveForm
            initial={FILLED}
            notice={
              <Alert tone="warning" title="This number may already be a lead">
                It has a lead for this project from 28 Nov 2026. 1 other lead for this number and
                project is waiting here.
              </Alert>
            }
          />
        </Card>
      </Specimen>
      <Specimen label="No name and a phone that is not a mobile number">
        <Card>
          <LiveForm
            initial={{ ...EMPTY, name: "R", phone: "12345" }}
            errors={{
              name: "Enter your name, at least 2 characters.",
              phone: "Enter a 10-digit mobile number that starts with 6, 7, 8 or 9.",
            }}
          />
        </Card>
      </Specimen>
      <Specimen label="A lead Google sent (its source cannot be changed), while saving">
        <Card>
          <LiveForm
            initial={{ ...FILLED, kind: "enquiry", visitDate: "", source: "google_ad" }}
            sourceLocked
            disabled
          />
        </Card>
      </Specimen>
    </div>
  );
}

/* ── LeadInboxTable ──────────────────────────────────────────────── */

const COLUMNS = {
  received: "Received",
  name: "Name",
  phone: "Phone",
  project: "Project",
  type: "Type",
  source: "Source",
  status: "Status",
  actions: "Actions",
};

const actionsFor = (sending = false) => ({
  edit: { label: "Edit", onClick: NOTHING },
  send: { label: "Send", onClick: NOTHING, pending: sending },
  discard: { label: "Discard", onClick: NOTHING },
});

const source = (word: string, campaign?: string) => (
  <>
    <span>{word}</span>
    {campaign ? <small className="text-caption text-muted">{campaign}</small> : null}
  </>
);

const WAITING: LeadInboxRow[] = [
  {
    id: "w1",
    received: "1 Dec 2026, 11:22 am",
    name: "Ravi Kumar",
    phone: { text: "+91 98765 43210", href: "tel:+919876543210" },
    project: "Kadal Vista",
    type: <Badge tone="featured">Site visit</Badge>,
    source: source("Meta ad", "Kadal Vista – December"),
    status: "Waiting",
    actions: actionsFor(),
    actionsFor: "Ravi Kumar",
  },
  {
    id: "w2",
    received: "1 Dec 2026, 10:05 am",
    name: "Meena S",
    phone: { text: "+91 90030 12345", href: "tel:+919003012345" },
    project: "No project yet",
    type: <Badge tone="info">Enquiry</Badge>,
    source: source("WhatsApp"),
    status: "Waiting",
    actions: actionsFor(true),
    actionsFor: "Meena S",
  },
];

const OTHERS: LeadInboxRow[] = [
  {
    id: "s1",
    received: "30 Nov 2026, 4:47 pm",
    name: "Arun Prakash",
    phone: { text: "+91 94440 55512", href: "tel:+919444055512" },
    project: "Marina Palms",
    type: <Badge tone="info">Enquiry</Badge>,
    source: source("Google ad", "Marina Palms search"),
    status: "Sent 30 Nov 2026",
    actionsFor: "Arun Prakash",
  },
  {
    id: "d1",
    received: "29 Nov 2026, 9:12 am",
    name: "No name yet",
    phone: null,
    project: "Cauvery Nest",
    type: <Badge tone="neutral">Brochure</Badge>,
    source: source("Phone call"),
    status: "Discarded: Wrong or fake number",
    actionsFor: "d1",
  },
];

export function LeadInboxTableDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Specimen
        label="Waiting: Edit, Discard and Send on each row (the second one is sending); a lead with no project yet"
        className="w-full"
      >
        <Stage tone="canvas" className="w-full">
          <LeadInboxTable
            caption="Lead inbox"
            columns={COLUMNS}
            rows={WAITING}
            noPhone="—"
            countText="2 of 2 leads"
            note="Only admins see the source and campaign."
          />
        </Stage>
      </Specimen>
      <Specimen
        label="Sent and discarded: no buttons; a lead with no name or phone"
        className="w-full"
      >
        <Stage tone="canvas" className="w-full">
          <LeadInboxTable
            caption="Lead inbox"
            columns={COLUMNS}
            rows={OTHERS}
            noPhone="—"
            countText="2 of 2 leads"
          />
        </Stage>
      </Specimen>
    </div>
  );
}
