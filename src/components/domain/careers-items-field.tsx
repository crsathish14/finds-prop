"use client";

/**
 * CareersItemsField: a list of points or steps (a title and a sentence) that the person adds, edits, reorders and removes.
 * Purpose: the "How we work" points (up to 6) and the "How to apply" steps (up to 5) in the admin's Careers page content
 *   (WEB-BL-022, ADR-273). Owner: design system. It holds no list of its own: the page keeps the rows, the errors and
 *   the words (already translated), and the order of the rows is the order the page shows them. A row with both boxes
 *   empty is left out of the saved page.
 * Props: title (names the list), items ({ id, title, text }[]; an id is kept by the page and never shown), onChange (the
 *   new list), max (how many the list may hold), limits ({ title, text }: the longest each box may be), errors (the
 *   message of each box with a problem, by row id), hint, disabled, words ({ row, titleLabel, textLabel, add, remove,
 *   drag, moveUp, moveDown, empty, full, count }), className. A new row starts empty and is added at the end; Add is off
 *   once the list is full.
 * Responsive: a row stacks its two boxes and the remove button on a phone; the title box and the sentence box sit side
 *   by side from 768 px. The grip and the arrows are 44 px targets (SortableRow).
 * Accessibility: the list is a named group; each row is named "Point 2" (words.row and its place); each box says what
 *   it is and which row; the buttons say which row they move or remove ("Move up: Start with the buyer"). Reordering works
 *   without dragging (the arrows). A problem shows an icon and words, tied to its box, not colour alone. The sentence
 *   box has a counter that is read politely.
 * States: empty, some rows, full, with errors on a row, disabled.
 * Dependencies: SortableList, SortableRow, Input, Textarea, Button, IconButton, Icon, cn. Tests: site-careers-parts.test.tsx;
 *   Design Lab "Careers" (WEB-BL-022).
 * UX reference: none drawn; follows the link list of the Site content pages (LinkListField).
 */
import { CircleAlert, Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { SortableList, SortableRow } from "@/components/patterns/sortable-list";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/cn";

type CareersItemRow = { id: string; title: string; text: string };

type CareersItemRowErrors = { title?: string; text?: string };

type CareersItemsWords = {
  /** Names a row with its place: "Point" makes "Point 2". */
  row: string;
  titleLabel: string;
  textLabel: string;
  add: string;
  /** Said before the row's name on each remove button: "Remove". */
  remove: string;
  drag: string;
  moveUp: string;
  moveDown: string;
  /** Shown instead of the rows when there are none. */
  empty: string;
  /** Shown when the list is full. */
  full: string;
};

type CareersItemsFieldProps = {
  title: string;
  items: readonly CareersItemRow[];
  onChange: (items: CareersItemRow[]) => void;
  max: number;
  limits: { title: number; text: number };
  errors?: Readonly<Record<string, CareersItemRowErrors>>;
  hint?: string;
  disabled?: boolean;
  words: CareersItemsWords;
  className?: string;
};

function RowError({ id, message }: { id: string; message: string }) {
  return (
    <p id={id} className="flex items-start gap-1 text-caption text-danger">
      <Icon icon={CircleAlert} size="sm" className="mt-px shrink-0" />
      <span>{message}</span>
    </p>
  );
}

function CareersItemsField({
  title,
  items,
  onChange,
  max,
  limits,
  errors = {},
  hint,
  disabled = false,
  words,
  className,
}: CareersItemsFieldProps) {
  const base = useId();
  const full = items.length >= max;
  const ids = items.map((item) => item.id);

  const change = (id: string, patch: Partial<Omit<CareersItemRow, "id">>) =>
    onChange(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));

  const reorder = (order: string[]) => {
    const byId = new Map(items.map((item) => [item.id, item]));
    onChange(order.flatMap((id) => byId.get(id) ?? []));
  };

  return (
    <div
      role="group"
      aria-label={title}
      data-slot="careers-items-field"
      className={cn("flex min-w-0 flex-col gap-3", className)}
    >
      {hint ? <p className="text-small text-muted">{hint}</p> : null}
      {items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-3 text-small text-muted">
          {words.empty}
        </p>
      ) : (
        <SortableList ids={ids} onReorder={reorder}>
          {items.map((item, index) => {
            const place = index + 1;
            const name = item.title.trim() || `${words.row} ${place}`;
            const problems = errors[item.id] ?? {};
            const titleError = `${base}-${item.id}-title-error`;
            const textError = `${base}-${item.id}-text-error`;
            return (
              <SortableRow
                key={item.id}
                id={item.id}
                // On a phone the grip and arrows share a line and the two boxes get the whole width below it.
                className="max-md:flex-wrap max-md:[&>button:first-child]:mr-auto max-md:[&>div]:order-last max-md:[&>div]:basis-full"
                labels={{
                  drag: `${words.drag}: ${name}`,
                  moveUp: `${words.moveUp}: ${name}`,
                  moveDown: `${words.moveDown}: ${name}`,
                }}
              >
                <div
                  role="group"
                  aria-label={`${words.row} ${place}`}
                  className="flex min-w-0 flex-col gap-2 md:flex-row md:items-start"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-2 md:flex-row">
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Input
                        value={item.title}
                        disabled={disabled}
                        maxLength={limits.title}
                        autoComplete="off"
                        aria-label={`${words.titleLabel} ${place}`}
                        aria-invalid={problems.title ? true : undefined}
                        aria-describedby={problems.title ? titleError : undefined}
                        onChange={(event) => change(item.id, { title: event.target.value })}
                      />
                      {problems.title ? (
                        <RowError id={titleError} message={problems.title} />
                      ) : null}
                    </div>
                    <div className="flex min-w-0 flex-[2] flex-col gap-1">
                      <Textarea
                        value={item.text}
                        disabled={disabled}
                        maxLength={limits.text}
                        rows={3}
                        className="min-h-20"
                        aria-label={`${words.textLabel} ${place}`}
                        invalid={Boolean(problems.text)}
                        aria-describedby={problems.text ? textError : undefined}
                        counter={`${item.text.length} / ${limits.text}`}
                        onChange={(event) => change(item.id, { text: event.target.value })}
                      />
                      {problems.text ? <RowError id={textError} message={problems.text} /> : null}
                    </div>
                  </div>
                  <IconButton
                    aria-label={`${words.remove}: ${name}`}
                    disabled={disabled}
                    className="self-end md:self-start"
                    onClick={() => onChange(items.filter((one) => one.id !== item.id))}
                  >
                    <Icon icon={Trash2} />
                  </IconButton>
                </div>
              </SortableRow>
            );
          })}
        </SortableList>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled || full}
          iconStart={<Icon icon={Plus} size="sm" />}
          onClick={() =>
            onChange([...items, { id: globalThis.crypto.randomUUID(), title: "", text: "" }])
          }
        >
          {words.add}
        </Button>
        <p className="flex items-center gap-3 text-caption text-muted">
          {full ? <span>{words.full}</span> : null}
          <span>
            {items.length} / {max}
          </span>
        </p>
      </div>
    </div>
  );
}

export { CareersItemsField };
export type { CareersItemRow, CareersItemRowErrors, CareersItemsFieldProps, CareersItemsWords };
