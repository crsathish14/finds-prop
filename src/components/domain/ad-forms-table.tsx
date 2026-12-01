/**
 * AdFormsTable: the Meta and Google lead forms linked to projects, on the admin's Ad forms tab (ADR-229 part B).
 * Purpose: which form (platform, form id and the admin's own name for it) sends its leads to which project, whether
 *   the link is on, and the buttons Edit and Remove. Owner: design system. It holds no state: the page passes the
 *   rows, already translated, with what each button does.
 * Props: caption (names the table), columns ({ platform, form, project, status, actions }, the heading words), rows
 *   ({ id, platform, formId, label (or none), project, status (a word such as "On" or "Off"), edit and remove
 *   ({ label, onClick }), actionsFor (the form the row is about, heard after each button's word) }), countText,
 *   className.
 * Responsive: a table from 1024 px of room, cards below that (the platform, then each value under its word, then the
 *   buttons). A long label or project wraps; the form id never breaks inside a number but wraps when it must.
 * Accessibility: a real table with its roles kept in the card layout; each button's visible word is followed by
 *   hidden text naming the form; the state is a word, never colour alone.
 * States: on, off, with and without a label, a long project name.
 * Dependencies: ResponsiveTable, Button, Icon. Tests: ad-form-parts.test.tsx; Design Lab "Admin" (ADR-229).
 * UX reference: none drawn; built from the Lead inbox table (LeadInboxTable) and approved in its pull request.
 */
import { Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import {
  ResponsiveTable,
  type ResponsiveTableColumn,
  type ResponsiveTableRow,
} from "@/components/patterns/responsive-table";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";

type AdFormsAction = { label: string; onClick: () => void };

type AdFormsRow = {
  id: string;
  platform: string;
  formId: string;
  label?: string | null;
  project: string;
  status: ReactNode;
  edit: AdFormsAction;
  remove: AdFormsAction;
  actionsFor: string;
};

type AdFormsTableProps = {
  caption: string;
  columns: { platform: string; form: string; project: string; status: string; actions: string };
  rows: AdFormsRow[];
  countText: string;
  className?: string;
};

function AdFormsTable({ caption, columns, rows, countText, className }: AdFormsTableProps) {
  const tableColumns: ResponsiveTableColumn[] = [
    { id: "platform", heading: columns.platform, role: "main", width: 12 },
    { id: "form", heading: columns.form, width: 26 },
    { id: "project", heading: columns.project, width: 24 },
    { id: "status", heading: columns.status, width: 10 },
    { id: "actions", heading: columns.actions, role: "actions", width: 28 },
  ];
  const tableRows: ResponsiveTableRow[] = rows.map((row) => ({
    id: row.id,
    cells: {
      platform: <b className="text-ink">{row.platform}</b>,
      form: (
        <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere]">
          {row.label ? <span className="text-ink">{row.label}</span> : null}
          <small className="text-caption text-muted tabular-nums">{row.formId}</small>
        </div>
      ),
      project: <span className="[overflow-wrap:anywhere]">{row.project}</span>,
      status: row.status,
      actions: (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            iconStart={<Icon icon={Pencil} size="sm" />}
            onClick={row.edit.onClick}
          >
            {row.edit.label} <VisuallyHidden>{row.actionsFor}</VisuallyHidden>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            iconStart={<Icon icon={Trash2} size="sm" />}
            onClick={row.remove.onClick}
          >
            {row.remove.label} <VisuallyHidden>{row.actionsFor}</VisuallyHidden>
          </Button>
        </div>
      ),
    },
  }));
  return (
    <div data-slot="ad-forms-table" className={cn("flex min-w-0 flex-col gap-3", className)}>
      <ResponsiveTable caption={caption} columns={tableColumns} rows={tableRows} />
      <p className="text-small text-muted">{countText}</p>
    </div>
  );
}

export { AdFormsTable };
export type { AdFormsAction, AdFormsRow, AdFormsTableProps };
