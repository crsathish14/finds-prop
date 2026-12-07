# ADR-240 · The legal pages are written by pasting one Markdown text, and there is a Refund policy page

- Status: Accepted. Owner in chat, 7 Dec 2026: "lets work on this. and the privacy policy and term of use should be more simpler like we paste one md text in the blog. lets plan then update", then "Yes, go ahead" to a plan that recommended the answers below. Built in pieces; this ADR is updated as each lands.
- Date: 2026-12-07
- Related: ADR-151 (the legal pages are edited by the admin; amended by this), ADR-172 and ADR-173 (the blog's Markdown paste flow, the model), ADR-053 (legal page shells; the cookie page stays in code), DEC-25 (the owner writes the final text)
- Class: C2 (a changed admin screen; a new public page)

## Context

ADR-151 gave the super admin a box editor for the Privacy Policy and the Terms of Use: a summary box, then sections made of paragraph, list and table blocks with Add, Remove and drag. It works, but a policy that was written elsewhere (or by an AI tool) has to be typed back in block by block. The blog already solved this: paste one Markdown text, see a preview, save. The owner also wants a Refund policy, which does not exist yet. The app takes no payments itself, so what the policy says (sponsor ads, featured listings) is the owner's to decide (DEC-25).

## Decision

1. **The stored text does not change.** A page is still `{ summary, sections[blocks] }` in the `site_settings` rows `legal_privacy` and `legal_terms` (and, with the Refund page, `legal_refund`), with `{ published, working }`, the same schema, the same Save draft and Publish, the same version and "Last updated" day. No migration. The public pages are not touched. Only the way the admin types the text changes. The Markdown is never stored, only the blocks it makes (as in ADR-172).
2. **A pure converter and a serializer** (`src/lib/legal-markdown/`; `lib/` holds pure helpers and the screen is in another feature, so the limits are repeated there and a test in the legal feature keeps them equal to `constants.ts`, the same way the site-content editor does):
   - **Markdown to page.** Text before the first `##` is the summary (several paragraphs are joined into one line). Each `##` starts a section; its anchor is made from the heading. Paragraphs, `-` and `1.` lists and Markdown tables are the three block kinds. A line `Table: Name` directly above a table names it; otherwise the table takes the section's heading. The first `#` line, when it comes before everything else, is the page title (fixed) and is left out.
   - **Plain text only**, as ADR-151 requires. Bold, italic and code marks are taken off; a link `[label](address)` is written out as `label (address)` so no address is lost; HTML is removed; images become their description; a quote and a code block become paragraphs; `###` and deeper become a paragraph; a numbered list becomes a bullet list; a nested list is flattened; an empty table cell becomes "–". Every change is a warning that names the line (or the count), so nothing disappears quietly.
   - **Errors stop the save**: no summary, a summary over 600 characters, no section, a section with nothing in it, a block before the first `##` (a list or table), a heading, list item, table or cell over its limit, more than 30 sections or 40 blocks in one. A paragraph over 4000 characters and a list over 40 items are split, with a warning.
   - **Page to Markdown.** The box opens on what is saved (the working copy, else the live text, else the text in code) written back as Markdown that converts to the same words: every mark and line start that could be read as formatting is escaped, so a page that was saved once reads back unchanged. A test does this for the three texts in code.
3. **Next pieces** (not in this change): the paste screen for `/admin/privacy` and `/admin/terms` (one box, a preview in the real reading layout, the warnings, a "Copy AI prompt" button, Save draft and Publish as now) replacing the box editor and its Lab parts; the Refund policy page (kind `refund`, `/refund-policy`, row `legal_refund`, a footer link, an admin tab, placeholder text in code with the draft notice); plain-language drafts of the three texts in `docs/legal/` for the owner and a lawyer to approve (nobody but the owner publishes legal text).

## Consequences

- This change adds code and tests only: nothing a visitor or an admin can see.
- All words of the new screens will be unapproved until the owner reviews them.
- The cookie page stays in code (its table must list what the code really stores, ADR-053).
- Rollback of this piece: delete `src/lib/legal-markdown/` and its two tests.
