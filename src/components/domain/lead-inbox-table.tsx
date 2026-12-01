/**
 * LeadInboxTable: the leads waiting in the admin's Lead inbox, and those already sent, discarded or kept as tests.
 * Purpose: the rows of the Lead inbox tab (ADR-229): when the lead came in, who, how to reach them, which project,
 *   what they asked for, where it came from, where it stands, and for a waiting lead the buttons Edit, Send and
 *   Discard. Owner: design system. It holds no state: the page passes the rows, already translated and formatted,
 *   with what each button does.
 * Props: caption (names the table), columns ({ received, name, phone, project, type, source, status, actions }, the
 *   heading words), rows ({ id, received, name, phone { text, href } or none, project, type (a Badge), source,
 *   status (where it stands, such as "Waiting" or "Sent 1 Dec"), actions (for a waiting lead: edit, send and discard,
 *   each { label, onClick }, send with `pending` while it works; leave out for any other), actionsFor (who the row is
 *   about, heard after each button's word) }), noPhone (a dash), countText, note, className.
 * Responsive: a table from 1024 px of room, cards below that (the time, then each value under its word, then the
 *   buttons). A long name, project or campaign wraps.
 * Accessibility: a real table with its roles kept in the card layout; the phone is a call link; each button's
 *   visible word is followed by hidden text naming the person; Send is the row's boxed button; the state is a word,
 *   never colour alone.
 * States: waiting (with the buttons, one sending), sent, discarded, test; no name, phone or project (a dash or
 *   "No project yet"); a long name and project.
 * Dependencies: ResponsiveTable, Button, Icon. Tests: lead-inbox-parts.test.tsx; Design Lab "Admin" (ADR-229).
 * UX reference: none drawn; built from the admin-leads screen (fp-leadspage) and approved in its pull request.
 */
import { Pencil, Send, Trash2 } from "lucide-react";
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

type LeadInboxAction = { label: string; onClick: () => void };

type LeadInboxRow = {
  id: string;
  received: string;
  name: string;
  phone?: { text: string; href: string } | null;
  project: string;
  type: ReactNode;
  source: ReactNode;
  status: ReactNode;
  /** Only for a waiting lead. */
  actions?: {
    edit: LeadInboxAction;
    send: LeadInboxAction & { pending?: boolean };
    discard: LeadInboxAction;
  };
  actionsFor: string;
};

type LeadInboxTableProps = {
  caption: string;
  columns: {
    received: string;
    name: string;
    phone: string;
    project: string;
    type: string;
    source: string;
    status: string;
    actions: string;
  };
  rows: LeadInboxRow[];
  /** What to show for a phone number that was not given: a dash, already formatted. */
  noPhone: string;
  countText: string;
  note?: string;
  className?: string;
};

function LeadInboxTable({
  caption,
  columns,
  rows,
  noPhone,
  countText,
  note,
  className,
}: LeadInboxTableProps) {
  const tableColumns: ResponsiveTableColumn[] = [
    { id: "received", heading: columns.received, role: "main", width: 12 },
    { id: "name", heading: columns.name, width: 12 },
    { id: "phone", heading: columns.phone, width: 12, nowrap: true },
    { id: "project", heading: columns.project, width: 13 },
    { id: "type", heading: columns.type, width: 9 },
    { id: "source", heading: columns.source, width: 11 },
    { id: "status", heading: columns.status, width: 10 },
    { id: "actions", heading: columns.actions, role: "actions", width: 21 },
  ];
  const tableRows: ResponsiveTableRow[] = rows.map((row) => ({
    id: row.id,
    cells: {
      received: <b className="text-ink">{row.received}</b>,
      name: <span className="text-ink [overflow-wrap:anywhere]">{row.name}</span>,
      phone: row.phone ? (
        <a
          href={row.phone.href}
          className="rounded-xs font-semibold text-primary underline decoration-line-strong underline-offset-4 hover:decoration-primary"
        >
          {row.phone.text}
        </a>
      ) : (
        noPhone
      ),
      project: <span className="[overflow-wrap:anywhere]">{row.project}</span>,
      type: row.type,
      source: (
        <div className="flex flex-col items-start gap-1 [overflow-wrap:anywhere]">{row.source}</div>
      ),
      status: row.status,
      actions: row.actions ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            iconStart={<Icon icon={Pencil} size="sm" />}
            onClick={row.actions.edit.onClick}
          >
            {row.actions.edit.label} <VisuallyHidden>{row.actionsFor}</VisuallyHidden>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            iconStart={<Icon icon={Trash2} size="sm" />}
            onClick={row.actions.discard.onClick}
          >
            {row.actions.discard.label} <VisuallyHidden>{row.actionsFor}</VisuallyHidden>
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconStart={<Icon icon={Send} size="sm" />}
            loading={row.actions.send.pending ?? false}
            onClick={row.actions.send.onClick}
          >
            {row.actions.send.label} <VisuallyHidden>{row.actionsFor}</VisuallyHidden>
          </Button>
        </div>
      ) : null,
    },
  }));
  return (
    <div data-slot="lead-inbox-table" className={cn("flex min-w-0 flex-col gap-3", className)}>
      <ResponsiveTable caption={caption} columns={tableColumns} rows={tableRows} />
      <p className="flex flex-wrap items-center justify-between gap-2 text-small text-muted">
        <span>{countText}</span>
        {note ? <span>{note}</span> : null}
      </p>
    </div>
  );
}

export { LeadInboxTable };
export type { LeadInboxAction, LeadInboxRow, LeadInboxTableProps };
