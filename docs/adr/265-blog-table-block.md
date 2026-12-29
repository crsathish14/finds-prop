# ADR-265 · Blog articles: the table block

- Status: Accepted for build on dev (step 3, PR 3a of `BLOG_LAYOUT_PLAN.md`; the planning chat, 23 Dec 2026). The owner was told the limits are 5 columns and 30 rows unless they say otherwise (open question Q3). The new words are drafts, listed in the pull request.
- Date: 2026-12-23
- Amends: ADR-144 (a sixth kind of block), ADR-169 (links inside a cell), ADR-172 and ADR-173 (the Markdown paste flow reads a pipe table and the AI prompt describes it)
- Related: ADR-143 (the Blog programme), ADR-262 (reading layout)
- Class: C2 (a migration). No new table, column, policy, grant, dependency or service.

## Context

A comparison of prices, charges or documents is easier to read as a table than as a list. Until now a pasted pipe table became one plain paragraph per row (ADR-172) and the AI prompt told assistants never to write tables, so columns were lost.

## Decision

- **A new block kind `table`:** `{ "type": "table", "header": [cell, ...], "rows": [[cell, ...], ...] }`.

  | Part    | Rule                                                                        |
  | ------- | --------------------------------------------------------------------------- |
  | columns | 1 to 5; the header holds one cell per column                                |
  | rows    | 1 to 30 under the header; every row has exactly as many cells as the header |
  | a cell  | plain text on one line (no line break), may be empty                        |
  | length  | a header cell at most 120 characters, any other cell at most 300            |
  | links   | `[label](address)` under ADR-169's rules, in header and body cells          |

  The whole body still holds at most 100 blocks and 100,000 bytes, and a table counts as one block.

- **Database:** one forward-only migration (`20261223140000_blog_tables.sql`) replaces `blog_block_is_valid` (knows the kind; the other five are checked exactly as before, so every stored body stays valid) and `blog_body_text` (reads the header, then each row left to right, links as their labels, an empty cell skipped). The search vector, the reading time and the search snippet therefore see a table's words and never its addresses. `blog_body_is_valid`, the grants and every table are unchanged. Rollback: fix forward with a migration that restores the ADR-169 bodies. Tests: `supabase/tests/blog_tables.test.sql` and `src/features/blog/__tests__/blog-tables.test.ts` use the same vectors; a parity test reads the migration.
- **Zod and the editor:** the same limits in `schemas.ts` and `constants.ts`. The editor shows a table as a grid of one-line boxes that scrolls sideways inside its own box; each box is named by its block, row and column; rows and columns are added and deleted with buttons (each a tab stop, turned off at the limits and at one row or one column). A link is typed as `[words](address)`; the save checks it and says which part is wrong. (The dialog of "Add link" belongs to a text box of a paragraph, not to 150 small cells.)
- **Reader:** real table markup (`table`, `thead`, `th scope="col"`, `tbody`, `td`) inside a box that scrolls sideways on its own (`overflow-x-auto`, `max-w-full`) so a phone's page never widens. The box can take focus so a keyboard can scroll it, and is named "Table N". The Markdown preview draws it with the same component.
- **Markdown:** the usual pipe table. A header row, a separator row of dashes and the rows; `\|` keeps a pipe inside a cell; alignment colons are ignored. Rows with too few or too many cells are made as wide as the widest (one warning). More than 30 rows become several tables that each repeat the header (one warning). A table the format cannot hold (more than 5 columns, no row under the header, a cell over the limit) still becomes plain paragraphs, one per row, with the warning it always had. The AI prompt no longer forbids tables: it describes the format and its limits (read from the same constants) and its example holds a table.
- **Structured data:** none. An article's JSON-LD never described its body, so it is unchanged; the plain text (`blocksToPlainText`, the excerpt, the reading time and the assistant's article tool) includes the cells.
- **Design Lab:** the article parts board and the block editor board show a table.

## Consequences

- A rolled-back application would not read a stored table (the strict reader refuses an unknown kind, and the page would show an empty body for that article). Production needs the migration before the code that writes tables; the release order is migration first.
- Merging deploys the migration to the dev database; production stays with the owner (ADR-201).
- Key points and "Also read" are PR 3b, with their own ADR.
