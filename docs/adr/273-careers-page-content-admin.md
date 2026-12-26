# ADR-273 · The admin page for the Careers page content

- Status: Accepted. Part of the owner-approved plan in `CAREERS_UI_PLAN.md` (step 1, approved 26 Dec 2026): every sentence and the picture of `/careers` are edited in the admin.
- Date: 2026-12-26
- Related: ADR-271 (the public Careers page and the `careers_page` setting), ADR-143 (the Careers module), ADR-202 (picture reducing), ADR-268 (a `site_settings` row with its own key), ADR-099 (the Site content editor)
- Class: C1 (an admin form on an existing setting). No migration, no new package, no sign-in change. Work item WEB-BL-022, PR 2 of 3 (PR 1 is the public list, PR 3 the job page).

## Context

PR 1 made `/careers` read its words and picture from the `careers_page` row of `site_settings`, with starting words until something is saved. Nobody could change them yet. The same pictures of PR 1's CI run also showed three flaws: a long banner button label and the place line ran past the right edge at 390 px, the arch panel on a wide screen showed only straight vertical bands, and the point and step titles of the starting words ended in a full stop.

## Decision

1. **Where.** `/admin/careers/content`, super admin only, opened by a "Page content" button at the top of the Careers admin list. It uses the Site content frame (`SiteContentLayout`): heading, a way back to the Careers list, the form beside a live preview, an alert for problems and the save bar (Discard, Save changes). The frame's tab bar is now optional, because this page is not one of the four Site content tabs; a link back replaces it.
2. **Boxes.** Banner (small line, headline, the words to colour, text, button words, picture and its description), How we work (show or hide, heading, up to 6 points with a title and a text, added, removed and reordered), Open jobs (heading), How to apply (show or hide, heading, up to 5 steps) and the search result (title and description). The form opens with the stored words, or with `CAREERS_PAGE_STARTING_WORDS` while nothing is saved.
3. **Saving.** A new Server Action `saveCareersPage` (super admin, the `admin_edit` rate limit) checks the form with `careersPageInputSchema`, builds the whole value (an item with both boxes empty is dropped; every key is present), checks it again with `careersPageSchema` (the same schema the public page reads with) and stores it through `publish(store, "careers_page", value)`, then refreshes `/careers` with `tagsAfterSiteSettingsChange()`. A saved page is used whole: an empty box is not drawn and a hidden section is not drawn. The headline is required; the words to colour must appear in the headline (the box says so when they do not); a picture needs a description.
4. **The picture.** Uploaded straight from the browser into the existing `site-assets` bucket, whose write policies already allow only an admin, under a new folder `careers/<unique>.<jpg|png|webp>`. Files are never put under `blog/`, because the hourly blog sweep deletes files it does not know there. The existing picture reducer runs first (hidden data removed, "lower the quality to fit?" when over the limit); the limit is 480 KB, under the bucket's 512 KB cap. The saved address must pass `isCareersPictureAddress` and point into `site-assets/careers/`. A file replaced, removed or never saved is deleted from the bucket; the previously saved file is deleted only after a successful save. If a tab is closed mid-edit an unsaved file can stay behind (it is not shown anywhere). No migration.
5. **Fixes from PR 1's pictures.** (a) The banner button and the place line wrap and shrink inside the column for any allowed text, and `CAREERS_PAGE_LIMITS.buttonLabel` is now 24 (was 40); an already saved longer label still shows, wrapped. (b) The arch panel is drawn as one SVG with arcs and `preserveAspectRatio="xMidYMax meet"`, so the curved tops show at every width. (c) The starting-word point and step titles no longer end in a full stop (the headline keeps its own).
6. **Words.** Plain English in `en.json` under `admin.siteContent.careers`; the labels are the admin's working words and are listed for the owner to confirm.
7. **Design Lab.** The Careers board shows the new page, the points and steps list and the picture box, and the banner demo shows the longest button words.

## Consequences

- The owner can edit every sentence and the picture of `/careers` without a developer; a save shows on the public page at once.
- A saved button label longer than 24 characters (possible only from PR 1's limit of 40) cannot be saved again until shortened; it still displays.
- Pictures live in a folder the blog sweep does not touch; orphan files are possible only after a closed tab and are harmless.
- PR 3 (the job page) is not part of this change; the application form, resume upload and extra job details are not approved and not built.
