/**
 * ElevationBox: the admin's "3D building" box on a project: paste the building description, Check it, look at it in
 * 3D, and Save, Undo or Remove it.
 * Purpose: the part of the admin project page that gives a project its real building in the 3D view (ADR-237, plan
 *   PR 3). Owner: design system. It holds no state of its own except whether the remove question is open: the page
 *   passes the text, the result of the last check, the message after a change, which button is working, whether there
 *   is a saved and a previous description, and every word, already translated.
 * Props: id (the section's anchor), words (see ElevationBoxWords), value and onChange (the text box), check (null
 *   before a check; { ok: true } or { ok: false, problems } after one: the problems are shown as they come), message
 *   (the line after a save, undo or remove, or why it was refused, with its tone; null for none), floorsMissing (the
 *   project has no G + N: a warning says to fill it in first and Save is off), hasCurrent (a description is saved:
 *   Remove is shown), hasPrevious (there is one to go back to: Undo is shown), busy (which button is working, or
 *   null), previewOpen and onTogglePreview (the 3D preview is shown only after the admin opens it), preview (what to
 *   show when it is open: the 3D view, or a still picture in the Design Lab), onCheck, onSave, onUndo, onRemove
 *   (called after the remove question is answered yes), className.
 * Responsive: one column; the buttons wrap; the preview keeps a 16:9 frame the width of the box.
 * Accessibility: a labelled region (FormSection). The text box has its label and hint; the check result and the
 *   message are live regions (a problem list is read at once, "Looks good" politely). While a button works, every
 *   button and the text box are off, and the busy one says so. Remove asks first (a danger dialog, Cancel focused).
 * States: no description yet, saved, with a previous one, checked and good, checked with problems, no G + N, saving,
 *   preview open and closed, after a change, refused.
 * Dependencies: FormSection, FormField, Textarea, Alert, Button, ConfirmDialog, Text, cn. Tests: elevation-box.test.tsx;
 *   Design Lab "Admin" (plan PR 3).
 * UX reference: none: the box has no approved screen; it follows the project form's sections. Every word is
 *   unapproved (D8).
 */
import type { ReactNode } from "react";
import { Alert } from "@/components/patterns/alert";
import { ConfirmDialog } from "@/components/patterns/confirm-dialog";
import { FormField } from "@/components/patterns/form-field";
import { FormSection } from "@/components/patterns/form-section";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type ElevationBoxWords = {
  title: string;
  description: string;
  label: string;
  hint: string;
  /** One line on what the 3D view shows now: the saved building, or a guessed tower. */
  status: string;
  check: string;
  looksGood: string;
  looksGoodText: string;
  /** The heading over the problems, with their count already in it. */
  problemsTitle: string;
  floorsMissing: string;
  showPreview: string;
  hidePreview: string;
  save: string;
  saving: string;
  undo: string;
  undoing: string;
  remove: string;
  removing: string;
  removeTitle: string;
  removeText: string;
  removeConfirm: string;
  cancel: string;
  /** Visitors see the change on their next load, and the project's own Save does not save this box. */
  note: string;
};

type ElevationBoxCheck = { ok: true } | { ok: false; problems: readonly string[] };

type ElevationBoxProps = {
  id?: string;
  words: ElevationBoxWords;
  value: string;
  onChange: (value: string) => void;
  check: ElevationBoxCheck | null;
  message: { tone: "success" | "warning" | "danger"; text: string } | null;
  floorsMissing: boolean;
  hasCurrent: boolean;
  hasPrevious: boolean;
  busy: "save" | "undo" | "remove" | null;
  previewOpen: boolean;
  onTogglePreview: () => void;
  preview: ReactNode;
  onCheck: () => void;
  onSave: () => void;
  onUndo: () => void;
  onRemove: () => void;
  className?: string;
};

function ElevationBox({
  id = "building-3d",
  words,
  value,
  onChange,
  check,
  message,
  floorsMissing,
  hasCurrent,
  hasPrevious,
  busy,
  previewOpen,
  onTogglePreview,
  preview,
  onCheck,
  onSave,
  onUndo,
  onRemove,
  className,
}: ElevationBoxProps) {
  const working = busy !== null;
  return (
    <FormSection
      id={id}
      title={words.title}
      description={words.description}
      className={cn("min-w-0", className)}
    >
      <Text tone="muted" variant="small" data-slot="elevation-status">
        {words.status}
      </Text>
      {floorsMissing ? <Alert tone="warning">{words.floorsMissing}</Alert> : null}
      <FormField label={words.label} hint={words.hint}>
        <Textarea
          value={value}
          rows={12}
          spellCheck={false}
          disabled={working}
          className="font-mono text-small"
          {...(check && !check.ok ? { "aria-invalid": true } : {})}
          onChange={(event) => onChange(event.target.value)}
        />
      </FormField>
      {check?.ok ? (
        <Alert tone="success" title={words.looksGood}>
          {words.looksGoodText}
        </Alert>
      ) : null}
      {check && !check.ok ? (
        <Alert tone="danger" title={words.problemsTitle}>
          <ul className="flex list-disc flex-col gap-1 pl-5 [overflow-wrap:anywhere]">
            {check.problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </Alert>
      ) : null}
      {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="secondary" disabled={working} onClick={onCheck}>
          {words.check}
        </Button>
        <Button
          type="button"
          variant="secondary"
          aria-expanded={previewOpen}
          onClick={onTogglePreview}
        >
          {previewOpen ? words.hidePreview : words.showPreview}
        </Button>
      </div>
      {previewOpen ? (
        <div
          data-slot="elevation-preview"
          className="relative aspect-video w-full overflow-hidden rounded-lg border border-line bg-canvas-sunken"
        >
          {preview}
        </div>
      ) : null}
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant="primary"
            loading={busy === "save"}
            disabled={floorsMissing || (working && busy !== "save")}
            onClick={onSave}
          >
            {busy === "save" ? words.saving : words.save}
          </Button>
          {hasPrevious ? (
            <Button
              type="button"
              variant="secondary"
              loading={busy === "undo"}
              disabled={working && busy !== "undo"}
              onClick={onUndo}
            >
              {busy === "undo" ? words.undoing : words.undo}
            </Button>
          ) : null}
          {hasCurrent ? (
            <ConfirmDialog
              tone="danger"
              title={words.removeTitle}
              description={words.removeText}
              confirmLabel={words.removeConfirm}
              cancelLabel={words.cancel}
              onConfirm={onRemove}
              trigger={
                <Button
                  type="button"
                  variant="danger-outline"
                  loading={busy === "remove"}
                  disabled={working && busy !== "remove"}
                >
                  {busy === "remove" ? words.removing : words.remove}
                </Button>
              }
            />
          ) : null}
        </div>
        <Text tone="muted" variant="small">
          {words.note}
        </Text>
      </div>
    </FormSection>
  );
}

export { ElevationBox };
export type { ElevationBoxCheck, ElevationBoxProps, ElevationBoxWords };
