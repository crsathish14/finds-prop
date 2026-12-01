"use client";

import { useState, type ReactNode } from "react";
import {
  AdFormLinkForm,
  type AdFormLinkField,
  type AdFormLinkValues,
  type AdFormLinkWords,
} from "@/components/domain/ad-form-link-form";
import { AdFormsTable, type AdFormsRow } from "@/components/domain/ad-forms-table";
import { Badge } from "@/components/ui/badge";
import { Specimen, Stage } from "../frame";

/**
 * The Ad forms parts in their states (ADR-229 part B): Plain English text; nothing here goes anywhere. The words are
 * those of `admin.leads.adForms` in en.json, which the owner approves with this change.
 */

const NOTHING = () => undefined;

/* ── AdFormLinkForm ──────────────────────────────────────────────── */

const WORDS: AdFormLinkWords = {
  platform: "Platform",
  formId: "Form ID",
  formIdHint: "The number of the lead form in Meta Ads Manager or Google Ads.",
  project: "Project",
  chooseProject: "Choose a project",
  label: "Name",
  labelHint: 'A name to recognise the form, such as "Cauvery Nest – Dec Meta". Only admins see it.',
  optional: "(optional)",
  active: "Link is on",
  activeHint: "When off, new leads from this form arrive with no project.",
  platformOptions: [
    { value: "meta", label: "Meta" },
    { value: "google", label: "Google" },
  ],
  projectOptions: [
    { value: "kadal-vista", label: "Kadal Vista" },
    { value: "cauvery-nest", label: "Cauvery Nest" },
  ],
};

const EMPTY: AdFormLinkValues = {
  platform: "google",
  formId: "",
  projectId: "",
  label: "",
  active: true,
};

const FILLED: AdFormLinkValues = {
  platform: "meta",
  formId: "1234567890123456",
  projectId: "cauvery-nest",
  label: "Cauvery Nest – Dec Meta",
  active: true,
};

function LiveForm({
  initial,
  errors,
  disabled,
}: {
  initial: AdFormLinkValues;
  errors?: Partial<Record<AdFormLinkField, string>>;
  disabled?: boolean;
}) {
  const [values, setValues] = useState(initial);
  return (
    <AdFormLinkForm
      id={`lab-ad-form-${initial.formId || "empty"}-${disabled ? "off" : "on"}`}
      values={values}
      {...(errors ? { errors } : {})}
      {...(disabled ? { disabled } : {})}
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

export function AdFormLinkFormDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Specimen label="Link a form: empty">
        <Card>
          <LiveForm initial={EMPTY} />
        </Card>
      </Specimen>
      <Specimen label="A Meta form, filled in">
        <Card>
          <LiveForm initial={FILLED} />
        </Card>
      </Specimen>
      <Specimen label="A form id that is already linked, and no project">
        <Card>
          <LiveForm
            initial={{ ...EMPTY, formId: "40000000001" }}
            errors={{
              formId: "This form is already linked to a project.",
              projectId: "This field is required.",
            }}
          />
        </Card>
      </Specimen>
      <Specimen label="Switched off, while saving">
        <Card>
          <LiveForm initial={{ ...FILLED, active: false }} disabled />
        </Card>
      </Specimen>
    </div>
  );
}

/* ── AdFormsTable ────────────────────────────────────────────────── */

const row = (
  id: string,
  platform: string,
  formId: string,
  label: string | null,
  project: string,
  active: boolean,
): AdFormsRow => ({
  id,
  platform,
  formId,
  label,
  project,
  status: <Badge tone={active ? "success" : "neutral"}>{active ? "On" : "Off"}</Badge>,
  edit: { label: "Edit", onClick: NOTHING },
  remove: { label: "Remove", onClick: NOTHING },
  actionsFor: label ?? formId,
});

const ROWS: AdFormsRow[] = [
  row("1", "Meta", "1234567890123456", "Cauvery Nest – Dec Meta", "Cauvery Nest", true),
  row("2", "Google", "40000000001", null, "Kadal Vista", true),
  row(
    "3",
    "Google",
    "40000000002",
    "Old search campaign",
    "Marina Palms Phase Two – Towers A, B and C",
    false,
  ),
];

const COLUMNS = {
  platform: "Platform",
  form: "Form",
  project: "Project",
  status: "Status",
  actions: "Actions",
};

export function AdFormsTableDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Specimen label="Three linked forms: one with no name, one switched off with a long project">
        <Stage>
          <AdFormsTable
            caption="Linked ad forms"
            columns={COLUMNS}
            rows={ROWS}
            countText="3 linked forms"
          />
        </Stage>
      </Specimen>
    </div>
  );
}
