# ADR-266 · Blog articles: the Key points and Also read blocks

- Status: Accepted for build on dev (step 3, PR 3b of `BLOG_LAYOUT_PLAN.md`; the planning chat, 24 Dec 2026). The owner was told Key points and a separate Also read box are built as planned unless they say otherwise (open question Q4). The new words are drafts, listed in the pull request.
- Date: 2026-12-24
- Amends: ADR-144 (a seventh and an eighth kind of block), ADR-169 (links inside a Key points line), ADR-172 and ADR-173 (the Markdown paste flow reads two marker lines and the AI prompt teaches them)
- Related: ADR-143 (the Blog programme), ADR-262 (reading layout and the contents list), ADR-265 (the table block, whose path this follows)
- Class: C2 (a migration). No new table, column, policy, grant, dependency or service.

## Context

A long article is easier to scan with a short summary box at the top, and a related article is easier to find when it is offered as its own highlighted link than as a link inside a paragraph (which already works).

## Decision

- **Two new block kinds.**

  | Kind         | Shape                                            | Rules                                                                                |
  | ------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------ |
  | `key_points` | `{ "type": "key_points", "items": [line, ...] }` | 3 to 5 lines; each 1 to 200 characters on one line (no line break); links as ADR-169 |
  | `also_read`  | `{ "type": "also_read", "post_id": "<uuid>" }`   | exactly these two keys; the id is lower-case hex in the usual 8-4-4-4-12 shape       |

  A body still holds at most 100 blocks and 100,000 bytes; each new block counts as one.

- **Key points** are written by the author. There is no AI call and no generated text. The reader draws them in a tinted box under a visible title (the words "Key points"). The title is a paragraph and the box is a named region, **not a heading**, so the article's outline and the contents list of ADR-262 (level-2 headings only) are unchanged: the new boxes add no contents entry.
- **Also read stores the other article's id and nothing else.** Not its title and not its address, because both change: renaming a published article changes its address (ADR-144), and its title can be edited. The page reads the current title and address when it draws (`getAlsoReadTargets`, public data read with the cookie-less client, cached under the Blog's tag).
  - **What shows when the other article is not public.** The read asks for `status = published` and the row policy hides drafts, archived articles and Trash, so an id with no answer has no entry and the block **draws nothing at all**. Its title and address never leave the database, so a draft's title cannot leak. An article never links to itself (the save refuses it, and the page ignores it).
  - **Renamed, republished, unpublished, trashed.** The read is cached under `CACHE_TAGS.blog`, which every publish, unpublish, rename, edit and move to Trash already refreshes (`tagsAfterBlogChange`), so the link follows the other article's current title and disappears or returns with its visibility. No new cache tag is needed. A stored id may point at an article that is a draft or later unpublished: that is allowed (the picker offers only published articles, but nothing forces the other article to stay published), and the block simply shows nothing meanwhile.
  - **The picker.** The editor offers the newest published articles (at most 500, never the article being edited) in a list. A stored id that is no longer in the list shows "This article is not published any more". The editor's preview draws the pick with its title.
- **Database:** one forward-only migration (`20261223170000_blog_key_points.sql`) replaces `blog_block_is_valid` so it knows the two kinds (the other six are checked exactly as before, so every stored body stays valid). `blog_body_text` is **not replaced**: it already reads the `items` of any block, so a Key points line counts like a list item (links as their labels), and it reads no part of an `also_read` block (it has only an id). The search vector, the reading time and the snippet therefore see the Key points words and **never another article's title**. `supabase/tests/blog_key_points.test.sql` proves both, including a search for the linked article's title finding only the linked article. `blog_body_is_valid`, the grants and every table are unchanged. Rollback: fix forward with a migration that restores the ADR-265 body (a stored new block would then be refused the next time its row is written). Tests: that file and `src/features/blog/__tests__/blog-key-points.test.ts` use the same vectors; the parity test reads the migration.
- **Zod and the editor:** the same limits in `schemas.ts` and `constants.ts`. Key points are typed one line each in the box used for list items (with the Add link button). Also read is a pick list. A new Key points block starts with three empty lines and a new Also read block with nothing picked; saving refuses either until it is complete.
- **Markdown paste flow.** Two marker lines, read by the converter:
  - `:::key-points`, then 3 to 5 bullet lines, then an optional closing line `:::`. The box also ends at a blank line. Fewer than 3, more than 5 or a line over 200 characters keeps the words as a plain bullet list, with one warning.
  - `:::also-read /blog/the-address`, one line. The pasted text can only name an article by its address, so the converter takes the list of published articles (`articles`, the same list the editor offers) and turns a known address into the id. The server converts again and looks the addresses up itself only when the text has such a marker (`BlogStore.publishedArticles`). An address that is not a published article of this site is left out, with a warning.
  - Neither marker is read inside a code fence, and ordinary text such as "Also read: [a page](/blog/x)" stays an ordinary paragraph.
- **The AI prompt** teaches both markers with their limits, read from the same constants, and its example holds both (the test converts it with no change reported). **The rule "keep the author's words, add nothing" stays and is stated again for the boxes**: the AI writes a Key points box or an Also read line only if the original article already has one, never makes a summary from the article's own text, and never invents an address.
- **Structured data:** none changed. The plain text, the excerpt and the reading time include Key points lines and never an Also read title.
- **Design Lab:** the article parts board and the block editor board show both blocks.

## Alternatives not taken

- **Store the slug.** The paste flow would need no lookup, but a rename (which changes the address) would silently break every link to the article.
- **Store the title with the id.** A copy goes stale on a rename and could keep a draft's title in another article's body (and in its search text).
- **A heading for the Key points title.** It would add a contents entry (or break the outline's levels).
- **Let the AI write Key points.** Rejected by the owner's brief: author-written only, no AI call, no cost.

## Consequences

- A rolled-back application would not read a stored new block (the strict reader refuses an unknown kind and the page would show an empty body for that article). Production needs the migration before the code that writes these blocks; the release order is migration first.
- Merging deploys the migration to the dev database; production stays with the owner (ADR-201).
- The admin's new and edit pages read one more list (the newest 500 published titles). A publication beyond 500 articles would need a search box in the picker.
