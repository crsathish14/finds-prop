/**
 * How much a legal page may hold, as the Markdown converter checks it. These are the legal feature's own limits
 * (`src/features/legal/constants.ts`, ADR-151). `lib/` cannot import a feature, so the numbers are repeated here and a
 * test in the legal feature keeps the two equal, the same way the site-content editor does.
 */
export const LEGAL_MD_LIMITS = {
  summary: 600,
  sections: 30,
  heading: 120,
  anchor: 60,
  blocks: 40,
  paragraph: 4000,
  listItems: 40,
  listItem: 1000,
  caption: 160,
  columns: 6,
  rows: 60,
  cell: 500,
  /** The pasted text itself: far above any real policy, low enough that the browser never freezes on a paste. */
  input: 120_000,
} as const;

/** The word that starts a line above a table and names it: `Table: What we collect`. */
export const TABLE_CAPTION_WORD = "Table:";
