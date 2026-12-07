# ADR-238 · The project page shows the builder's plot photos

- Status: Superseded by ADR-239 (the same day: a plot's photos became its project images, and this section was removed). Accepted at first. Owner in chat, 7 Dec 2026: found that a plot project with only plot photos had no picture on its page ("Shree Balajee Garden"), asked to show plot images on the project page, and approved the plan: a separate section (not the gallery) and the words "Plot photos" and "Plot photo 1".
- Date: 2026-12-07
- Related: ADR-046 (projects), ADR-086 and ADR-088 (the project form and its media groups), ADR-232 (projects in the home rows)
- Class: C2 (a migration: one database function read again; a section the approved design did not have)

## Context

The builder's form collects four image groups: project images, floor plans, elevations and plot images (up to 20 each). ADR-088 says the public page shows floor plans, elevations and plot images as pictures, but the page was built for two groups only: the gallery from the project images and a "Floor plans" section from the floor plans. The page's read, `public_project()`, did not give the plot images at all, so a plot project whose builder uploaded only plot photos had no gallery and no picture on its page.

## Decision

1. **`public_project()` also gives `plot_images`**, next to `floor_plans`, in a new migration (`20261207100000`). Nothing else about the read changes: only an approved, published project of an active builder is given, grants are unchanged.
2. **The page reads it with a default of an empty list**, so the code works before and after the migration reaches a database.
3. **A "Plot photos" section** after the floor plans, drawn the same way: a grid of pictures, each opening full size in a new tab, captioned "Plot photo 1", "Plot photo 2" and so on. It is left out whole when the project has none, as every other empty section is. It shows for any project that has plot photos, not only for a plot-type project. The project sheet of Explore in 3D shows it too, since it draws the same screen.
4. **The gallery and the cover are not changed.** They still come from the project images only, so a project with no project images still has no gallery and its home-row card still has no picture. A fallback to the first plot photo was offered and not asked for.
5. **Elevations stay unread** by the public page.

## Consequences

- Tests: `supabase/tests/public_project_plot_images.test.sql` (4 checks: the photos in order, an empty list when none, nothing for a project that is not live, elevations still not given); unit tests for the read (with and without the key), for the page handing the addresses to the screen, and for the section (shown, opens in a new tab, left out when empty). The Design Lab project board draws the section.
- The words "Plot photos" and "Plot photo {number}" are the owner's, approved in chat on 7 Dec 2026.
- Production: the migration reaches production only through the release workflow. Until it runs there, the section stays empty on production and nothing breaks.
- Rollback: put back the read of `20261128090000` in a new migration and revert the page change; nothing stored is touched.
