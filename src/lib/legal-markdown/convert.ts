import { LEGAL_MD_LIMITS as LIMITS, TABLE_CAPTION_WORD } from "./limits";

/**
 * Pasted Markdown in, a legal page's text out (ADR-240, which amends ADR-151 part C). Pure: no framework, no storage, no
 * dependency, so the browser can run it for a live preview and the server can run it again before saving. What comes out
 * has exactly the shape the legal page already stores (summary, sections of paragraph / list / table blocks), and the
 * server checks it with the same schema as any save, so what the preview shows is what is stored. The Markdown itself is
 * never stored.
 *
 * Read: text before the first `##` is the summary; each `##` starts a section; paragraphs, `-` and `1.` lists and
 * Markdown tables are the three block kinds. A line `Table: Name` right above a table names it (else the table takes the
 * section's heading). The first `#` line before everything else is the page title, which is fixed, so it is left out.
 *
 * The legal text is plain text (ADR-151): nothing is interpreted as markup. Bold, italic and code marks are taken off the
 * words, a link `[label](address)` becomes `label (address)` so no address is lost, and every change is reported as a
 * warning that names the line, so nothing disappears quietly. A problem that would make the save fail is an error.
 */

export type LegalMdBlock =
  | { type: "paragraph"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; caption: string; head: string[]; rows: string[][] };

export type LegalMdSection = { id: string; heading: string; blocks: LegalMdBlock[] };

/** A legal page's text without its kind, version or date: what the editor reads and writes. */
export type LegalMdDocument = { summary: string; sections: LegalMdSection[] };

export type LegalMdWarningCode =
  | "titleLater"
  | "headingDeep"
  | "numbered"
  | "nestedList"
  | "formatting"
  | "link"
  | "image"
  | "html"
  | "codeBlock"
  | "quote"
  | "rule"
  | "split"
  | "emptyCell"
  | "tableShape";

export type LegalMdErrorCode =
  | "inputTooBig"
  | "summaryMissing"
  | "summaryTooLong"
  | "blockBeforeHeading"
  | "noSections"
  | "emptySection"
  | "headingTooLong"
  | "tooManySections"
  | "tooManyBlocks"
  | "itemTooLong"
  | "tableTooBig"
  | "cellTooLong";

/** What was changed and where: `line` is the 1-based line of the pasted text; `count` and `detail` say how much and what. */
export type LegalMdWarning = {
  code: LegalMdWarningCode;
  line: number | null;
  count?: number;
  detail?: string;
};
/** A problem that stops the save. */
export type LegalMdError = {
  code: LegalMdErrorCode;
  line: number | null;
  count?: number;
  detail?: string;
};

export type LegalMdConversion = {
  document: LegalMdDocument;
  warnings: LegalMdWarning[];
  errors: LegalMdError[];
};

/** Private-use characters stand in for text that must not be read as Markdown while the rest is worked on. */
const OPEN = String.fromCharCode(0xe000);
const CLOSE = String.fromCharCode(0xe001);
const ESCAPE_BASE = 0xe100;
const ESCAPABLE = "\\`*_{}[]()#+-.!|>~<";
const RESTORE_ESCAPE = new RegExp("[\\uE100-\\uE1FF]", "g");
const RESTORE_ADDRESS = new RegExp(`${OPEN}(\\d+)${CLOSE}`, "g");
const ESCAPED = /\\([\\`*_{}[\]()#+\-.!|><~])/g;

const CANDIDATE = /\[([^[\]]*)\]\(([^)]*)\)/g;
const IMAGE = /!\[([^\]]*)\]\(([^)]*)\)/g;
const TAG = /<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>/g;
const HIDDEN_BLOCKS = /<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const COMMENT = /<!--[\s\S]*?-->/g;
const AUTOLINK = /<((?:https?:\/\/|mailto:)[^\s<>]+)>/g;

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}>/;
const LIST = /^([ \t]*)([-*+]|\d{1,9}[.)])[ \t]+(\S.*)$/;
const TABLE_SEPARATOR = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

/** The mark of a cell that was empty in the pasted table: the schema does not accept an empty cell. */
export const EMPTY_CELL = "–";

type Context = {
  warnings: LegalMdWarning[];
  errors: LegalMdError[];
  /** How many pieces of formatting were taken off, and how many links were written out: ONE summary warning each. */
  formatting: number;
  links: number;
  rules: number;
  emptyCells: number;
};

const warn = (
  context: Context,
  code: LegalMdWarningCode,
  line: number | null,
  extra: { detail?: string; count?: number } = {},
): void => {
  context.warnings.push({ code, line, ...extra });
};

const fail = (
  context: Context,
  code: LegalMdErrorCode,
  line: number | null,
  extra: { detail?: string; count?: number } = {},
): void => {
  context.errors.push({ code, line, ...extra });
};

const shorten = (text: string, max = 60): string =>
  text.length <= max ? text : `${text.slice(0, max - 1)}…`;

/** The address of a `[label](address "title")`: the title part is dropped, `<...>` brackets are taken off. */
function addressOf(raw: string): string {
  const text = raw.trim();
  const spaced = /^(\S+)[ \t]+["'(].*$/.exec(text);
  const first = spaced?.[1] ?? text;
  return first.startsWith("<") && first.endsWith(">") ? first.slice(1, -1) : first;
}

/** Bold, italic, strike and code marks off the words (the words stay); counts what it took off. */
const FORMATTING: readonly RegExp[] = [
  /`+([^`]+?)`+/g,
  /~~(?=\S)(.+?)(?<=\S)~~/g,
  /\*\*(?=\S)(.+?)(?<=\S)\*\*/g,
  /(?<![A-Za-z0-9_])__(?=\S)(.+?)(?<=\S)__(?![A-Za-z0-9_])/g,
  /(?<!\*)\*(?=[^\s*])([^*]+?)(?<=[^\s*])\*(?!\*)/g,
  /(?<![A-Za-z0-9_])_(?=[^\s_])([^_]+?)(?<=[^\s_])_(?![A-Za-z0-9_])/g,
];

/** One inline run of Markdown as plain words, safe for the schema (no control or private-use characters). */
function inline(raw: string, line: number, context: Context): string {
  const addresses: string[] = [];
  // A tab or line break is a space; any other control, format or private-use character is dropped.
  let text = raw.replace(/\p{C}/gu, (char) => (/\s/.test(char) ? " " : ""));

  // A backslash before a mark makes it a plain character: set it aside until the end (so `\<b>` is never a tag).
  text = text.replace(ESCAPED, (_whole: string, char: string) =>
    String.fromCharCode(ESCAPE_BASE + ESCAPABLE.indexOf(char)),
  );

  let changedHtml = false;
  const markHtml = (replacement: string) => (): string => {
    changedHtml = true;
    return replacement;
  };
  text = text
    .replace(COMMENT, markHtml(""))
    .replace(HIDDEN_BLOCKS, markHtml(""))
    .replace(AUTOLINK, "$1")
    .replace(TAG, markHtml(""));
  if (changedHtml) warn(context, "html", line);
  text = text.replace(IMAGE, (_whole: string, alt: string, address: string) => {
    warn(context, "image", line, { detail: shorten(alt.trim() || address.trim()) });
    return alt;
  });
  // A link is written out as `label (address)`; the address is set aside so a `*` or `_` in it is never read as a mark.
  text = text.replace(CANDIDATE, (_whole: string, rawLabel: string, rawAddress: string) => {
    const label = rawLabel.trim();
    const address = addressOf(rawAddress);
    const same =
      address === "" || address === label || address === `mailto:${label}` || label === "";
    if (same) return address === "" || label !== "" ? label : address;
    context.links += 1;
    return `${label} (${OPEN}${addresses.push(address) - 1}${CLOSE})`;
  });
  for (const pattern of FORMATTING) {
    text = text.replace(pattern, (_whole: string, inner: string) => {
      context.formatting += 1;
      return inner;
    });
  }

  return text
    .replace(RESTORE_ADDRESS, (_whole: string, index: string) => addresses[Number(index)] ?? "")
    .replace(RESTORE_ESCAPE, (char: string) => ESCAPABLE[char.charCodeAt(0) - ESCAPE_BASE] ?? "")
    .replace(/\s+/g, " ")
    .replace(/\p{C}/gu, "")
    .trim();
}

/** Cuts a long text into pieces of at most `max` characters: at a sentence end in the second half, else at a space. */
function splitText(input: string, max: number): string[] {
  const pieces: string[] = [];
  let rest = input;
  while (rest.length > max) {
    let cut = -1;
    let space = -1;
    for (let index = max; index > 0; index -= 1) {
      if (!/\s/.test(rest.charAt(index))) continue;
      if (space === -1) space = index;
      if (/[.!?]/.test(rest.charAt(index - 1))) {
        cut = index;
        break;
      }
    }
    if (cut <= max / 2) cut = space;
    if (cut <= 0) {
      cut = max;
      if (/[\uD800-\uDBFF]/.test(rest.charAt(cut - 1))) cut -= 1;
    }
    pieces.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest !== "") pieces.push(rest);
  return pieces;
}

const indentOf = (line: string): number => {
  let width = 0;
  for (const char of line) {
    if (char === " ") width += 1;
    else if (char === "\t") width += 4;
    else break;
  }
  return width;
};

/** Splits one table row into its cells; a `\|` is a pipe inside a cell. */
function cellsOf(row: string): string[] {
  const trimmed = row
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "");
  return trimmed.split(/(?<!\\)\|/);
}

/**
 * The anchor of a section: its heading as lower case words joined by hyphens (accents dropped), starting with a letter,
 * and not the same as one already taken, so the contents list never jumps to the wrong section. The legal schema's rule.
 */
export function legalAnchorOf(heading: string, place: number, taken: ReadonlySet<string>): string {
  const words = heading
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const base = (/^[a-z]/.test(words) ? words : `section-${place}${words ? `-${words}` : ""}`)
    .slice(0, LIMITS.anchor - 4)
    .replace(/-+$/g, "");
  let id = base;
  for (let attempt = 2; taken.has(id); attempt += 1) id = `${base}-${attempt}`;
  return id;
}

type Draft = { heading: string; line: number; blocks: LegalMdBlock[] };

export function convertLegalMarkdown(source: string): LegalMdConversion {
  const context: Context = {
    warnings: [],
    errors: [],
    formatting: 0,
    links: 0,
    rules: 0,
    emptyCells: 0,
  };
  const empty: LegalMdDocument = { summary: "", sections: [] };

  if (source.length > LIMITS.input) {
    fail(context, "inputTooBig", null, { count: LIMITS.input });
    return { document: empty, warnings: [], errors: context.errors };
  }

  const lines = (source.charCodeAt(0) === 0xfeff ? source.slice(1) : source)
    .replace(/\r\n?/g, "\n")
    .split("\n");

  const summaryParts: string[] = [];
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  let seenTitle = false;
  let seenContent = false;
  let caption: string | null = null;

  const tableStart = (at: number): boolean =>
    (lines[at] ?? "").includes("|") &&
    TABLE_SEPARATOR.test(lines[at + 1] ?? "") &&
    (lines[at + 1] ?? "").includes("|");

  const startsBlock = (at: number): boolean => {
    const line = lines[at] ?? "";
    if (FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line)) return true;
    const item = LIST.exec(line);
    if (item && (/^[-*+]$/.test(item[2] ?? "") || /^1[.)]$/.test(item[2] ?? ""))) return true;
    return tableStart(at);
  };

  /** Puts a block in the current section; before any `##` only a paragraph is allowed (it is the summary). */
  const put = (block: LegalMdBlock, line: number): void => {
    seenContent = true;
    if (current) {
      current.blocks.push(block);
      return;
    }
    if (block.type === "paragraph") summaryParts.push(block.text);
    else fail(context, "blockBeforeHeading", line, { detail: block.type });
  };

  const addParagraph = (text: string, line: number): void => {
    if (text === "") return;
    const pieces = splitText(text, LIMITS.paragraph);
    if (pieces.length > 1)
      warn(context, "split", line, { detail: "paragraph", count: pieces.length });
    for (const piece of pieces) put({ type: "paragraph", text: piece }, line);
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index] ?? "";
    const number = index + 1;

    if (line.trim() === "") {
      index += 1;
      continue;
    }

    // Fenced code: kept as one plain paragraph.
    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[1] ?? "```";
      const closing = new RegExp(
        `^ {0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}[ \\t]*$`,
      );
      const body: string[] = [];
      index += 1;
      while (index < lines.length) {
        const next = lines[index] ?? "";
        index += 1;
        if (closing.test(next)) break;
        body.push(next);
      }
      warn(context, "codeBlock", number);
      addParagraph(
        body
          .map((part) => part.trim())
          .filter((part) => part !== "")
          .join(" ")
          .replace(/\p{C}/gu, ""),
        number,
      );
      continue;
    }

    // A heading.
    const heading = HEADING.exec(line);
    if (heading) {
      const hashes = (heading[1] ?? "#").length;
      const words = inline(heading[2] ?? "", number, context);
      index += 1;
      if (words === "") continue;
      if (hashes === 1 && !seenTitle && !seenContent && drafts.length === 0) {
        // The page's own title is fixed, so the first title line is only read and left out.
        seenTitle = true;
        continue;
      }
      if (hashes >= 3) {
        warn(context, "headingDeep", number, { count: hashes });
        addParagraph(words, number);
        continue;
      }
      if (hashes === 1) warn(context, "titleLater", number);
      if (words.length > LIMITS.heading) {
        fail(context, "headingTooLong", number, { count: words.length });
        continue;
      }
      seenContent = true;
      caption = null;
      current = { heading: words, line: number, blocks: [] };
      drafts.push(current);
      continue;
    }

    // A horizontal rule is dropped.
    if (RULE.test(line)) {
      context.rules += 1;
      index += 1;
      continue;
    }

    // A table.
    if (tableStart(index)) {
      const rows: string[] = [line];
      index += 2;
      while (
        index < lines.length &&
        (lines[index] ?? "").trim() !== "" &&
        (lines[index] ?? "").includes("|")
      ) {
        rows.push(lines[index] ?? "");
        index += 1;
      }
      const grid = rows.map((row) =>
        cellsOf(row).map((cell) => {
          const words = inline(cell, number, context);
          if (words === "") context.emptyCells += 1;
          return words === "" ? EMPTY_CELL : words;
        }),
      );
      const head = grid[0] ?? [];
      let reshaped = false;
      const body = grid.slice(1).map((row) => {
        if (row.length === head.length) return row;
        reshaped = true;
        return Array.from({ length: head.length }, (_unused, place) => row[place] ?? EMPTY_CELL);
      });
      if (reshaped) warn(context, "tableShape", number);
      if (head.length > LIMITS.columns) {
        fail(context, "tableTooBig", number, { detail: "columns", count: head.length });
      } else if (body.length > LIMITS.rows) {
        fail(context, "tableTooBig", number, { detail: "rows", count: body.length });
      } else if (grid.some((row) => row.some((cell) => cell.length > LIMITS.cell))) {
        fail(context, "cellTooLong", number, { count: LIMITS.cell });
      } else if (body.length === 0) {
        // A table with a header and no rows has nothing to keep.
        warn(context, "tableShape", number);
      } else {
        put(
          {
            type: "table",
            caption: (caption ?? current?.heading ?? "Table").slice(0, LIMITS.caption),
            head,
            rows: body,
          },
          number,
        );
      }
      caption = null;
      continue;
    }

    // A quote: its marks are dropped and its words are a paragraph.
    if (QUOTE.test(line)) {
      const parts: string[] = [];
      while (index < lines.length && QUOTE.test(lines[index] ?? "")) {
        parts.push((lines[index] ?? "").replace(/^(?: {0,3}>[ \t]?)+/, ""));
        index += 1;
      }
      warn(context, "quote", number);
      addParagraph(inline(parts.join(" "), number, context), number);
      continue;
    }

    // A list: bullets or numbers; a nested item is flattened; a line that continues an item joins it.
    const first = LIST.exec(line);
    if (first) {
      const ordered = /^\d/.test(first[2] ?? "");
      const items: string[] = [];
      let nested = 0;
      while (index < lines.length) {
        const next = lines[index] ?? "";
        const item = LIST.exec(next);
        if (item && !RULE.test(next)) {
          const deep = indentOf(item[1] ?? "") >= 2;
          if (!deep && /^\d/.test(item[2] ?? "") !== ordered) break;
          if (deep) nested += 1;
          items.push(item[3] ?? "");
          index += 1;
        } else if (next.trim() === "") {
          let after = index + 1;
          while (after < lines.length && (lines[after] ?? "").trim() === "") after += 1;
          const following = LIST.exec(lines[after] ?? "");
          if (
            following &&
            !RULE.test(lines[after] ?? "") &&
            (indentOf(following[1] ?? "") >= 2 || /^\d/.test(following[2] ?? "") === ordered)
          )
            index = after;
          else break;
        } else if (!startsBlock(index) || indentOf(next) >= 2) {
          items[items.length - 1] = `${items[items.length - 1] ?? ""} ${next.trim()}`;
          index += 1;
        } else break;
      }
      if (ordered) warn(context, "numbered", number);
      if (nested > 0) warn(context, "nestedList", number, { count: nested });
      const texts: string[] = [];
      for (const item of items) {
        const words = inline(item, number, context);
        if (words === "") continue;
        if (words.length > LIMITS.listItem) {
          fail(context, "itemTooLong", number, { count: words.length });
          continue;
        }
        texts.push(words);
      }
      const chunks = Math.ceil(texts.length / LIMITS.listItems);
      if (chunks > 1) warn(context, "split", number, { detail: "list", count: chunks });
      for (let at = 0; at < texts.length; at += LIMITS.listItems)
        put({ type: "list", items: texts.slice(at, at + LIMITS.listItems) }, number);
      continue;
    }

    // Anything else is a paragraph: its lines run on until a blank line or the start of another kind of block.
    const parts: string[] = [];
    while (
      index < lines.length &&
      (lines[index] ?? "").trim() !== "" &&
      (parts.length === 0 || !startsBlock(index))
    ) {
      parts.push((lines[index] ?? "").trim().replace(/\\$/, ""));
      index += 1;
    }
    const words = inline(parts.join(" "), number, context);
    // `Table: Name` on a line of its own, right above a table, names that table.
    let after = index;
    while (after < lines.length && (lines[after] ?? "").trim() === "") after += 1;
    if (parts.length === 1 && words.startsWith(TABLE_CAPTION_WORD) && tableStart(after)) {
      caption = words.slice(TABLE_CAPTION_WORD.length).trim() || null;
      continue;
    }
    addParagraph(words, number);
  }

  if (context.formatting > 0) warn(context, "formatting", null, { count: context.formatting });
  if (context.links > 0) warn(context, "link", null, { count: context.links });
  if (context.rules > 0) warn(context, "rule", null, { count: context.rules });
  if (context.emptyCells > 0) warn(context, "emptyCell", null, { count: context.emptyCells });

  const summary = summaryParts.join(" ").trim();
  if (summary === "") fail(context, "summaryMissing", null);
  else if (summary.length > LIMITS.summary)
    fail(context, "summaryTooLong", null, { count: summary.length });

  if (drafts.length === 0) fail(context, "noSections", null);
  if (drafts.length > LIMITS.sections)
    fail(context, "tooManySections", null, { count: drafts.length });

  const taken = new Set<string>();
  const sections: LegalMdSection[] = drafts.map((draft, place) => {
    if (draft.blocks.length === 0) fail(context, "emptySection", draft.line);
    if (draft.blocks.length > LIMITS.blocks)
      fail(context, "tooManyBlocks", draft.line, { count: draft.blocks.length });
    const id = legalAnchorOf(draft.heading, place + 1, taken);
    taken.add(id);
    return { id, heading: draft.heading, blocks: draft.blocks };
  });

  return {
    document: { summary, sections },
    warnings: context.warnings,
    errors: context.errors,
  };
}
