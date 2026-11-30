/**
 * BuyerInterestList: the admin's Buyer interest rows, one group for each builder or agent (ADR-226).
 * Purpose: who showed interest in which home, what earned the points, whether the customer may be shared, and the
 *   two things the admin can do: Send to builder (with an optional note) and Dismiss / Restore. Owner: buyer interest.
 *   It holds no state: the page passes the text, already translated, and what each button does.
 * Props: label (names the whole list), groups ({ id, title, tag, rows }[]): each row has id, customer, home, points,
 *   earned, tags ({ label, tone }[]: opt-in, call back, enquired directly, shared), week ("Shared this week: 1 of 3"),
 *   send ({ label, disabled, reason, onClick } or nothing in the Closed tab), note (the open note form, or nothing),
 *   toggle ({ label, onClick, pending }: Dismiss or Restore).
 * Responsive: one card per row at every width; the facts wrap, the buttons wrap under them.
 * Accessibility: each group is a section named by its builder; each row is a list item; a disabled Send says why in
 *   visible text linked to the button (aria-describedby); the note box has a visible label.
 * States: call back on top, opted in, not opted in, enquired directly (Send greyed), shared, the note open and
 *   sending, Closed (Restore).
 * Dependencies: Badge, Button, Heading, Label, Text, Textarea, cn. Tests: buyer-interest-list.test.tsx; Design Lab
 *   "Admin" (Buyer interest).
 * UX reference: none drawn; the rules and the main words are the owner's approved plan of 30 Nov 2026 (ADR-226).
 */
import { useId } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Heading } from "@/components/ui/heading";
import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";

type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info" | "outline";

type InterestNote = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  submitLabel: string;
  cancelLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
  pending?: boolean;
};

type InterestRow = {
  id: string;
  customer: string;
  home: string;
  points: string;
  earned: string;
  tags: { label: string; tone: BadgeTone }[];
  week: string;
  send?: { label: string; disabled: boolean; reason?: string; onClick: () => void };
  note?: InterestNote | null;
  toggle: { label: string; onClick: () => void; pending?: boolean };
};

type InterestGroup = { id: string; title: string; tag?: string; rows: InterestRow[] };

function NoteForm({ note }: { note: InterestNote }) {
  const fieldId = useId();
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={fieldId}>{note.label}</Label>
      <Textarea
        id={fieldId}
        value={note.value}
        maxLength={500}
        rows={3}
        onChange={(event) => note.onChange(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={note.onSubmit}
          loading={note.pending === true}
          disabled={note.pending === true}
        >
          {note.submitLabel}
        </Button>
        <Button size="sm" variant="ghost" onClick={note.onCancel} disabled={note.pending === true}>
          {note.cancelLabel}
        </Button>
      </div>
    </div>
  );
}

function RowCard({ row }: { row: InterestRow }) {
  const reasonId = useId();
  return (
    <li className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <b className="text-ink [overflow-wrap:anywhere]">{row.customer}</b>
          <Text variant="caption" className="[overflow-wrap:anywhere]">
            {row.home}
          </Text>
        </div>
        <Badge tone="info">{row.points}</Badge>
      </div>
      <Text variant="caption" tone="muted">
        {row.earned}
      </Text>
      <div className="flex flex-wrap gap-2">
        {row.tags.map((tag) => (
          <Badge key={tag.label} tone={tag.tone}>
            {tag.label}
          </Badge>
        ))}
        <Badge tone="outline">{row.week}</Badge>
      </div>
      {row.note ? <NoteForm note={row.note} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        {row.send && !row.note ? (
          <Button
            size="sm"
            variant="secondary"
            disabled={row.send.disabled}
            onClick={row.send.onClick}
            {...(row.send.reason ? { "aria-describedby": reasonId } : {})}
          >
            {row.send.label}
          </Button>
        ) : null}
        <Button
          size="sm"
          variant="ghost"
          onClick={row.toggle.onClick}
          loading={row.toggle.pending === true}
          disabled={row.toggle.pending === true}
        >
          {row.toggle.label}
        </Button>
        {row.send?.reason ? (
          <Text id={reasonId} variant="caption" tone="muted">
            {row.send.reason}
          </Text>
        ) : null}
      </div>
    </li>
  );
}

function GroupSection({ group }: { group: InterestGroup }) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Heading as="h2" size="3" id={titleId}>
          {group.title}
        </Heading>
        {group.tag ? <Badge tone="neutral">{group.tag}</Badge> : null}
      </div>
      <ul className="flex flex-col gap-3">
        {group.rows.map((row) => (
          <RowCard key={row.id} row={row} />
        ))}
      </ul>
    </section>
  );
}

function BuyerInterestList({ label, groups }: { label: string; groups: InterestGroup[] }) {
  return (
    <div aria-label={label} role="group" className="flex flex-col gap-6">
      {groups.map((group) => (
        <GroupSection key={group.id} group={group} />
      ))}
    </div>
  );
}

export { BuyerInterestList };
export type { InterestGroup, InterestRow, InterestNote };
