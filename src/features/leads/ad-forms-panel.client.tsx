"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AdFormLinkForm,
  type AdFormLinkField,
  type AdFormLinkValues,
} from "@/components/domain/ad-form-link-form";
import { AdFormsTable, type AdFormsRow } from "@/components/domain/ad-forms-table";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { EmptyState } from "@/components/patterns/empty-state";
import { ManagerDrawer } from "@/components/patterns/manager-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { failureText, fieldErrorText, type Translator } from "@/i18n/failure-text";
import { notify } from "@/lib/notify";
import type { ActionFailure, ActionResult } from "@/types/action";
import { AD_PLATFORMS, type AdPlatform } from "./constants";
import type { DeleteAdFormInput, SaveAdFormInput } from "./schemas";
import type { AdFormView } from "./view";

/** What the drawer sends: the typed values, with the link being changed (if any). */
export type AdFormSaveInput = Omit<SaveAdFormInput, "platform" | "projectId"> & {
  platform: string;
  projectId: string;
};

export type AdFormActions = {
  save: (input: AdFormSaveInput) => Promise<ActionResult<{ adFormId: string }>>;
  remove: (input: DeleteAdFormInput) => Promise<ActionResult<{ adFormId: string }>>;
};

const FORM_ID = "ad-form-link-form";

const EMPTY_VALUES: AdFormLinkValues = {
  platform: "google",
  formId: "",
  projectId: "",
  label: "",
  active: true,
};

const isField = (field: string): field is AdFormLinkField => field in EMPTY_VALUES;

const PLATFORM_KEYS = { meta: "meta", google: "google" } as const satisfies Record<
  AdPlatform,
  string
>;

/**
 * The "Ad forms" tab (ADR-229 part B): each Meta or Google lead form linked to the project it advertises, so its
 * leads arrive in the Lead inbox with the project chosen. "Link a form" and Edit open the drawer; Remove asks first.
 * A form not linked still sends its leads; they arrive with no project. After each change the page is read again.
 */
export function AdFormsPanel({
  forms,
  projects,
  actions,
}: {
  forms: AdFormView[];
  projects: { id: string; name: string }[];
  actions: AdFormActions;
}) {
  const translate = useTranslations("admin.leads.adForms");
  const everything = useTranslations() as unknown as Translator;
  const router = useRouter();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AdFormView | null>(null);
  const [values, setValues] = useState<AdFormLinkValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<Partial<Record<AdFormLinkField, string>>>({});
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<AdFormView | null>(null);
  const [removePending, setRemovePending] = useState(false);

  const platformWord = (platform: AdPlatform) =>
    everything(`admin.leads.adForms.platforms.${PLATFORM_KEYS[platform]}`);
  const nameOf = (form: AdFormView) => form.label ?? form.formId;

  const openAdd = () => {
    setEditing(null);
    setValues(EMPTY_VALUES);
    setErrors({});
    setDrawerOpen(true);
  };

  const openEdit = (form: AdFormView) => {
    setEditing(form);
    setValues({
      platform: form.platform,
      formId: form.formId,
      projectId: form.projectId,
      label: form.label ?? "",
      active: form.active,
    });
    setErrors({});
    setDrawerOpen(true);
  };

  const change = <Field extends AdFormLinkField>(field: Field, value: AdFormLinkValues[Field]) => {
    setValues((previous) => ({ ...previous, [field]: value }));
    setErrors((previous) =>
      Object.fromEntries(Object.entries(previous).filter(([name]) => name !== field)),
    );
  };

  /** Puts a failure's field messages on their boxes; true when at least one box got one. */
  const showFieldErrors = (failure: ActionFailure): boolean => {
    const next: Partial<Record<AdFormLinkField, string>> = {};
    for (const [field, problems] of Object.entries(failure.fieldErrors ?? {})) {
      const first = problems[0];
      if (first && isField(field)) next[field] = fieldErrorText(everything, first);
    }
    setErrors(next);
    return Object.keys(next).length > 0;
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const result = await actions.save({
        platform: values.platform,
        formId: values.formId,
        projectId: values.projectId,
        label: values.label,
        active: values.active,
        ...(editing ? { id: editing.id } : {}),
      });
      if (!result.ok) {
        if (result.code === "NOT_FOUND") {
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

  const remove = async () => {
    if (!removing || removePending) return;
    setRemovePending(true);
    try {
      const result = await actions.remove({ id: removing.id });
      if (!result.ok && result.code !== "NOT_FOUND") {
        notify.error(failureText(everything, result));
      } else {
        notify.success(translate("toast.removed"));
      }
      setRemoving(null);
      router.refresh();
    } finally {
      setRemovePending(false);
    }
  };

  const rowOf = (form: AdFormView): AdFormsRow => ({
    id: form.id,
    platform: platformWord(form.platform),
    formId: form.formId,
    label: form.label,
    project: form.projectName,
    status: (
      <Badge tone={form.active ? "success" : "neutral"}>
        {translate(form.active ? "on" : "off")}
      </Badge>
    ),
    edit: { label: translate("edit"), onClick: () => openEdit(form) },
    remove: { label: translate("remove"), onClick: () => setRemoving(form) },
    actionsFor: nameOf(form),
  });

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex justify-end">
        <Button
          type="button"
          variant="primary"
          iconStart={<Icon icon={Plus} size="sm" />}
          onClick={openAdd}
        >
          {translate("add")}
        </Button>
      </div>
      {forms.length === 0 ? (
        <EmptyState title={translate("empty.title")} description={translate("empty.text")} />
      ) : (
        <AdFormsTable
          caption={translate("table.caption")}
          columns={{
            platform: translate("table.platform"),
            form: translate("table.form"),
            project: translate("table.project"),
            status: translate("table.status"),
            actions: translate("table.actions"),
          }}
          rows={forms.map(rowOf)}
          countText={translate("count", { count: forms.length })}
        />
      )}
      <ManagerDrawer
        open={drawerOpen}
        onOpenChange={(open) => (saving ? undefined : setDrawerOpen(open))}
        title={translate(editing ? "form.editTitle" : "form.addTitle")}
        description={translate("form.description")}
        closeLabel={everything("admin.leads.close")}
        cancelLabel={translate("form.cancel")}
        submitLabel={translate("form.save")}
        formId={FORM_ID}
        pending={saving}
      >
        <AdFormLinkForm
          id={FORM_ID}
          values={values}
          errors={errors}
          onChange={change}
          onSubmit={() => void save()}
          disabled={saving}
          words={{
            platform: translate("form.platform"),
            formId: translate("form.formId"),
            formIdHint: translate("form.formIdHint"),
            project: translate("form.project"),
            chooseProject: translate("form.chooseProject"),
            label: translate("form.label"),
            labelHint: translate("form.labelHint"),
            optional: translate("form.optional"),
            active: translate("form.active"),
            activeHint: translate("form.activeHint"),
            platformOptions: AD_PLATFORMS.map((platform) => ({
              value: platform,
              label: platformWord(platform),
            })),
            projectOptions: projects.map((project) => ({ value: project.id, label: project.name })),
          }}
        />
      </ManagerDrawer>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => (open || removePending ? undefined : setRemoving(null))}
        tone="warning"
        icon={<Icon icon={Trash2} />}
        title={translate("removeDialog.title")}
        description={translate("removeDialog.text", {
          form: removing ? nameOf(removing) : "",
          project: removing?.projectName ?? "",
        })}
        confirmLabel={translate("removeDialog.confirm")}
        cancelLabel={translate("removeDialog.cancel")}
        onConfirm={() => void remove()}
        loading={removePending}
      />
    </div>
  );
}
