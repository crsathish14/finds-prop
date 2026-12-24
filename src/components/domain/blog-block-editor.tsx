"use client";

/**
 * BlogBlockEditor: the editor of an article's body, block by block.
 * Purpose: ADR-143 and ADR-144 store an article as blocks (heading, paragraph, list, quote, image, table, key points, also read). This lets the admin add a
 *   block of each kind, write its fields, move it up or down and delete it, with no markup to learn. Owner: design
 *   system. It keeps nothing but what the person is typing into a box: the page keeps the blocks and passes the
 *   words, and the connected page decides how a picture is chosen and sent.
 * Props: blocks (the body now), onChange (the new body), imageUrl (the address a stored picture path is shown from),
 *   onChooseImage (called with the block's place when the person asks to choose or replace its picture; the page then
 *   sets the block's `path`), errors (a message for a block by its place, already translated), max (how many blocks
 *   the article may hold, default 100), disabled, className. A heading is level 2 or 3, a list is bulleted or numbered
 *   and takes one item a line, a quote may have a credit, a paragraph, a list and a quote have an "Add link" control
 *   (ADR-169), a table is a grid of one-line boxes with add and remove buttons for rows and columns (ADR-265), Key points take one line a box line, 3 to 5 of them (ADR-266), an Also read block is a list of the published articles (`alsoReadChoices`, never this article) to pick one from, and a heading says the article's title is already the page's main heading, a picture has a required description and an optional caption.
 * Responsive: one column of cards at every width; the Add buttons wrap; the move and delete buttons keep 44 px targets.
 * Accessibility: each block is a group named by its kind and place ("Block 2: Paragraph"); every button says which block
 *   it acts on ("Move block 2 up"); the first block's Up and the last block's Down are disabled; a block that is
 *   deleted or moved keeps focus on the same kind of button; an error is a message tied to its box; a full list says
 *   so in words and turns the Add buttons off.
 * States: empty, each kind of block, a picture not chosen yet, a picture chosen, an error on a block, first, last, full,
 *   disabled (while saving).
 * Dependencies: BlogLinkTextField, FormField, Input, Button, IconButton, SegmentedControl, CardCover, Icon, next-intl.
 * Tests: blog-editor.test.tsx; Design Lab "Blog block editor" (ADR-143).
 * UX reference: none yet; drawn for the owner's approval (the Blog editor, ADR-143 section 5).
 */
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Heading2,
  Image as ImageIcon,
  List,
  ListChecks,
  Pilcrow,
  Plus,
  Quote,
  Table2,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { FormField } from "@/components/patterns/form-field";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { cn } from "@/lib/cn";
import type { BlogBlock } from "./blog-blocks";
import { BlogLinkTextField } from "./blog-link-text-field";
import { CardCover } from "./property-card-controls.client";

type BlockKind = BlogBlock["type"];

type BlogBlockEditorProps = {
  blocks: readonly BlogBlock[];
  onChange: (blocks: BlogBlock[]) => void;
  imageUrl: (path: string) => string;
  onChooseImage: (index: number) => void;
  /** The published articles an "Also read" block may point at (never the article being edited), newest first. */
  alsoReadChoices?: readonly { id: string; title: string }[];
  errors?: Readonly<Record<number, string>>;
  max?: number;
  disabled?: boolean;
  className?: string;
};

const KINDS: readonly { kind: BlockKind; icon: LucideIcon }[] = [
  { kind: "heading", icon: Heading2 },
  { kind: "paragraph", icon: Pilcrow },
  { kind: "list", icon: List },
  { kind: "quote", icon: Quote },
  { kind: "image", icon: ImageIcon },
  { kind: "table", icon: Table2 },
  { kind: "key_points", icon: ListChecks },
  { kind: "also_read", icon: BookOpen },
];

/** The limits of a table block (ADR-265); the schema and the database hold the same ones. */
const TABLE_COLUMNS_MAX = 5;
const TABLE_ROWS_MAX = 30;
const TABLE_HEADER_CELL_MAX = 120;
const TABLE_CELL_MAX = 300;

/** The words of each kind (static keys, so the messages check can see them). */
const KIND_WORDS = {
  heading: "admin.blog.editor.kinds.heading",
  paragraph: "admin.blog.editor.kinds.paragraph",
  list: "admin.blog.editor.kinds.list",
  quote: "admin.blog.editor.kinds.quote",
  image: "admin.blog.editor.kinds.image",
  table: "admin.blog.editor.kinds.table",
  key_points: "admin.blog.editor.kinds.key_points",
  also_read: "admin.blog.editor.kinds.also_read",
} as const satisfies Record<BlockKind, string>;

const ADD_WORDS = {
  heading: "admin.blog.editor.add.heading",
  paragraph: "admin.blog.editor.add.paragraph",
  list: "admin.blog.editor.add.list",
  quote: "admin.blog.editor.add.quote",
  image: "admin.blog.editor.add.image",
  table: "admin.blog.editor.add.table",
  key_points: "admin.blog.editor.add.key_points",
  also_read: "admin.blog.editor.add.also_read",
} as const satisfies Record<BlockKind, string>;

/** What a new block of each kind starts as. */
function emptyBlock(kind: BlockKind): BlogBlock {
  switch (kind) {
    case "heading":
      return { type: "heading", level: 2, text: "" };
    case "paragraph":
      return { type: "paragraph", text: "" };
    case "list":
      return { type: "list", ordered: false, items: [""] };
    case "quote":
      return { type: "quote", text: "" };
    case "image":
      return { type: "image", path: "", alt: "" };
    case "table":
      return { type: "table", header: ["", ""], rows: [["", ""]] };
    case "key_points":
      return { type: "key_points", items: ["", "", ""] };
    case "also_read":
      return { type: "also_read", post_id: "" };
  }
}

function BlogBlockEditor({
  blocks,
  onChange,
  imageUrl,
  onChooseImage,
  alsoReadChoices = [],
  errors = {},
  max = 100,
  disabled = false,
  className,
}: BlogBlockEditorProps) {
  const translate = useTranslations();
  const full = blocks.length >= max;

  const replace = (index: number, block: BlogBlock) =>
    onChange(blocks.map((existing, place) => (place === index ? block : existing)));
  const remove = (index: number) => onChange(blocks.filter((_, place) => place !== index));
  const move = (index: number, by: -1 | 1) => {
    const target = index + by;
    if (target < 0 || target >= blocks.length) return;
    const next = [...blocks];
    const moved = next[index];
    const other = next[target];
    if (!moved || !other) return;
    next[index] = other;
    next[target] = moved;
    onChange(next);
  };

  return (
    <div data-slot="blog-block-editor" className={cn("flex min-w-0 flex-col gap-4", className)}>
      {blocks.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong bg-canvas-sunken p-5 text-small text-muted">
          {translate("admin.blog.editor.empty")}
        </p>
      ) : (
        <ol className="flex flex-col gap-4">
          {blocks.map((block, index) => {
            const place = index + 1;
            const kind = translate(KIND_WORDS[block.type]);
            const error = errors[index];
            return (
              <li key={index}>
                <div
                  role="group"
                  aria-label={translate("admin.blog.editor.blockLabel", { place, kind })}
                  className="flex min-w-0 flex-col gap-4 rounded-xl border border-line bg-surface p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-overline text-muted">{`${place}. ${kind}`}</p>
                    <div className="flex items-center">
                      <IconButton
                        type="button"
                        aria-label={translate("admin.blog.editor.moveUp", { place })}
                        disabled={disabled || index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <Icon icon={ArrowUp} />
                      </IconButton>
                      <IconButton
                        type="button"
                        aria-label={translate("admin.blog.editor.moveDown", { place })}
                        disabled={disabled || index === blocks.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <Icon icon={ArrowDown} />
                      </IconButton>
                      <IconButton
                        type="button"
                        aria-label={translate("admin.blog.editor.remove", { place })}
                        disabled={disabled}
                        onClick={() => remove(index)}
                      >
                        <Icon icon={Trash2} />
                      </IconButton>
                    </div>
                  </div>
                  <BlockFields
                    block={block}
                    place={place}
                    error={error}
                    disabled={disabled}
                    imageUrl={imageUrl}
                    alsoReadChoices={alsoReadChoices}
                    onChange={(next) => replace(index, next)}
                    onChooseImage={() => onChooseImage(index)}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <div className="flex flex-col gap-2">
        <p className="text-small font-semibold text-ink">
          {translate("admin.blog.editor.addTitle")}
        </p>
        <div className="flex flex-wrap gap-2">
          {KINDS.map(({ kind, icon }) => (
            <Button
              key={kind}
              type="button"
              variant="secondary"
              size="sm"
              iconStart={<Icon icon={icon} />}
              disabled={disabled || full}
              onClick={() => onChange([...blocks, emptyBlock(kind)])}
            >
              {translate(ADD_WORDS[kind])}
            </Button>
          ))}
        </div>
        <p className="text-caption text-muted" aria-live="polite">
          {full
            ? translate("admin.blog.editor.full", { max })
            : translate("admin.blog.editor.count", { count: blocks.length, max })}
        </p>
      </div>
    </div>
  );
}

type BlockFieldsProps = {
  block: BlogBlock;
  place: number;
  error: string | undefined;
  disabled: boolean;
  imageUrl: (path: string) => string;
  alsoReadChoices: readonly { id: string; title: string }[];
  onChange: (block: BlogBlock) => void;
  onChooseImage: () => void;
};

function BlockFields({
  block,
  place,
  error,
  disabled,
  imageUrl,
  alsoReadChoices,
  onChange,
  onChooseImage,
}: BlockFieldsProps) {
  const translate = useTranslations();
  const problem = error ? { error } : {};

  if (block.type === "heading") {
    return (
      <div className="flex flex-col gap-4">
        <SegmentedControl
          aria-label={translate("admin.blog.editor.headingLevel", { place })}
          size="sm"
          value={String(block.level)}
          onValueChange={(value) => onChange({ ...block, level: value === "3" ? 3 : 2 })}
          options={[
            { value: "2", label: translate("admin.blog.editor.level2") },
            { value: "3", label: translate("admin.blog.editor.level3") },
          ]}
        />
        <FormField
          label={translate("admin.blog.editor.headingText")}
          hint={translate("admin.blog.editor.headingHint")}
          {...problem}
        >
          <Input
            value={block.text}
            disabled={disabled}
            maxLength={160}
            onChange={(event) => onChange({ ...block, text: event.target.value })}
          />
        </FormField>
      </div>
    );
  }

  if (block.type === "paragraph") {
    return (
      <BlogLinkTextField
        label={translate("admin.blog.editor.paragraphText")}
        hint={translate("admin.blog.editor.linkHint")}
        value={block.text}
        disabled={disabled}
        maxLength={5000}
        place={place}
        error={error}
        onValueChange={(text) => onChange({ ...block, text })}
      />
    );
  }

  if (block.type === "list") {
    return (
      <div className="flex flex-col gap-4">
        <SegmentedControl
          aria-label={translate("admin.blog.editor.listKind", { place })}
          size="sm"
          value={block.ordered ? "numbered" : "bulleted"}
          onValueChange={(value) => onChange({ ...block, ordered: value === "numbered" })}
          options={[
            { value: "bulleted", label: translate("admin.blog.editor.bulleted") },
            { value: "numbered", label: translate("admin.blog.editor.numbered") },
          ]}
        />
        <BlogLinkTextField
          label={translate("admin.blog.editor.listItems")}
          hint={translate("admin.blog.editor.listHint")}
          value={block.items.join("\n")}
          disabled={disabled}
          place={place}
          error={error}
          onValueChange={(text) => onChange({ ...block, items: text.split("\n") })}
        />
      </div>
    );
  }

  if (block.type === "quote") {
    return (
      <div className="flex flex-col gap-4">
        <BlogLinkTextField
          label={translate("admin.blog.editor.quoteText")}
          value={block.text}
          disabled={disabled}
          maxLength={1000}
          rows={3}
          place={place}
          error={error}
          onValueChange={(text) => onChange({ ...block, text })}
        />
        <FormField
          label={translate("admin.blog.editor.quoteCite")}
          optionalLabel={translate("admin.blog.editor.optional")}
        >
          <Input
            value={block.cite ?? ""}
            disabled={disabled}
            maxLength={120}
            onChange={(event) => onChange({ ...block, cite: event.target.value })}
          />
        </FormField>
      </div>
    );
  }

  if (block.type === "table") {
    return (
      <TableFields
        block={block}
        place={place}
        error={error}
        disabled={disabled}
        onChange={onChange}
      />
    );
  }

  if (block.type === "key_points") {
    return (
      <BlogLinkTextField
        label={translate("admin.blog.editor.keyPointsText")}
        hint={translate("admin.blog.editor.keyPointsHint", { min: 3, max: 5, length: 200 })}
        value={block.items.join("\n")}
        disabled={disabled}
        place={place}
        error={error}
        onValueChange={(text) => onChange({ ...block, items: text.split("\n") })}
      />
    );
  }

  if (block.type === "also_read") {
    const known = alsoReadChoices.some((choice) => choice.id === block.post_id);
    return (
      <FormField
        label={translate("admin.blog.editor.alsoReadPick")}
        hint={translate("admin.blog.editor.alsoReadHint")}
        {...problem}
      >
        <Select
          value={block.post_id}
          disabled={disabled}
          onChange={(event) => onChange({ ...block, post_id: event.target.value })}
        >
          <option value="">{translate("admin.blog.editor.alsoReadNone")}</option>
          {block.post_id !== "" && !known ? (
            <option value={block.post_id}>{translate("admin.blog.editor.alsoReadGone")}</option>
          ) : null}
          {alsoReadChoices.map((choice) => (
            <option key={choice.id} value={choice.id}>
              {choice.title}
            </option>
          ))}
        </Select>
      </FormField>
    );
  }

  const chosen = block.path !== "";
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start">
        <div className="relative aspect-16/10 w-full shrink-0 overflow-hidden rounded-lg bg-canvas-sunken md:w-56">
          <CardCover src={chosen ? imageUrl(block.path) : undefined} alt="" sizes="224px" />
        </div>
        <div className="flex flex-col gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={disabled}
            onClick={onChooseImage}
          >
            {chosen
              ? translate("admin.blog.editor.replacePicture")
              : translate("admin.blog.editor.choosePicture")}
          </Button>
          <p className="text-caption text-muted">{translate("admin.blog.editor.pictureRules")}</p>
        </div>
      </div>
      <FormField
        label={translate("admin.blog.editor.imageAlt")}
        hint={translate("admin.blog.editor.imageAltHint")}
        {...problem}
      >
        <Input
          value={block.alt}
          disabled={disabled}
          maxLength={200}
          onChange={(event) => onChange({ ...block, alt: event.target.value })}
        />
      </FormField>
      <FormField
        label={translate("admin.blog.editor.imageCaption")}
        optionalLabel={translate("admin.blog.editor.optional")}
      >
        <Input
          value={block.caption ?? ""}
          disabled={disabled}
          maxLength={200}
          onChange={(event) => onChange({ ...block, caption: event.target.value })}
        />
      </FormField>
    </div>
  );
}

type TableBlockValue = Extract<BlogBlock, { type: "table" }>;

type TableFieldsProps = {
  block: TableBlockValue;
  place: number;
  error: string | undefined;
  disabled: boolean;
  onChange: (block: BlogBlock) => void;
};

/**
 * The cells of a table block as a grid of one-line boxes that scrolls sideways inside its own box on a phone. Every box
 * has a name that says its row and column; rows and columns are added and removed with buttons (each a tab stop), and
 * the buttons turn off at the limits. A link is typed as [words](address) (the hint says so); the save checks it.
 */
function TableFields({ block, place, error, disabled, onChange }: TableFieldsProps) {
  const translate = useTranslations();
  const columns = block.header.length;
  const rows = block.rows.length;

  const setHeader = (column: number, value: string) =>
    onChange({
      ...block,
      header: block.header.map((cell, at) => (at === column ? value : cell)),
    });
  const setCell = (row: number, column: number, value: string) =>
    onChange({
      ...block,
      rows: block.rows.map((cells, at) =>
        at === row ? cells.map((cell, index) => (index === column ? value : cell)) : cells,
      ),
    });
  const addColumn = () =>
    onChange({
      ...block,
      header: [...block.header, ""],
      rows: block.rows.map((cells) => [...cells, ""]),
    });
  const removeColumn = (column: number) =>
    onChange({
      ...block,
      header: block.header.filter((_, at) => at !== column),
      rows: block.rows.map((cells) => cells.filter((_, at) => at !== column)),
    });
  const addRow = () => onChange({ ...block, rows: [...block.rows, block.header.map(() => "")] });
  const removeRow = (row: number) =>
    onChange({ ...block, rows: block.rows.filter((_, at) => at !== row) });

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <p className="text-caption text-muted">
        {translate("admin.blog.editor.tableHint", {
          columns: TABLE_COLUMNS_MAX,
          rows: TABLE_ROWS_MAX,
        })}
      </p>
      <div
        // Tabbable so a keyboard can scroll the grid sideways, even when every box in it is turned off.
        tabIndex={0}
        role="region"
        aria-label={translate("admin.blog.editor.tableScroll", { place })}
        className="w-0 min-w-full overflow-x-auto pb-2"
      >
        <div className="flex w-max flex-col gap-2">
          <div className="flex items-center gap-2">
            {block.header.map((_, column) => (
              <div key={column} className="flex w-40 shrink-0 items-center justify-between">
                <span className="text-overline text-muted">
                  {translate("admin.blog.editor.tableColumn", { column: column + 1 })}
                </span>
                <IconButton
                  type="button"
                  aria-label={translate("admin.blog.editor.tableRemoveColumn", {
                    column: column + 1,
                    place,
                  })}
                  disabled={disabled || columns <= 1}
                  onClick={() => removeColumn(column)}
                >
                  <Icon icon={X} />
                </IconButton>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {block.header.map((cell, column) => (
              <div key={column} className="w-40 shrink-0">
                <Input
                  className="font-semibold"
                  aria-label={translate("admin.blog.editor.tableHeaderCell", {
                    column: column + 1,
                    place,
                  })}
                  value={cell}
                  disabled={disabled}
                  maxLength={TABLE_HEADER_CELL_MAX}
                  onChange={(event) => setHeader(column, event.target.value)}
                />
              </div>
            ))}
          </div>
          {block.rows.map((cells, row) => (
            <div key={row} className="flex items-center gap-2">
              {cells.map((cell, column) => (
                <div key={column} className="w-40 shrink-0">
                  <Input
                    aria-label={translate("admin.blog.editor.tableCell", {
                      row: row + 1,
                      column: column + 1,
                      place,
                    })}
                    value={cell}
                    disabled={disabled}
                    maxLength={TABLE_CELL_MAX}
                    onChange={(event) => setCell(row, column, event.target.value)}
                  />
                </div>
              ))}
              <IconButton
                type="button"
                aria-label={translate("admin.blog.editor.tableRemoveRow", { row: row + 1, place })}
                disabled={disabled || rows <= 1}
                onClick={() => removeRow(row)}
              >
                <Icon icon={Trash2} />
              </IconButton>
            </div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          iconStart={<Icon icon={Plus} />}
          disabled={disabled || rows >= TABLE_ROWS_MAX}
          onClick={addRow}
        >
          {translate("admin.blog.editor.tableAddRow")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          iconStart={<Icon icon={Plus} />}
          disabled={disabled || columns >= TABLE_COLUMNS_MAX}
          onClick={addColumn}
        >
          {translate("admin.blog.editor.tableAddColumn")}
        </Button>
      </div>
      <p className="text-caption text-muted" aria-live="polite">
        {translate("admin.blog.editor.tableSize", { columns, rows })}
      </p>
      {error ? (
        <p role="alert" className="text-small text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export { BlogBlockEditor, emptyBlock };
