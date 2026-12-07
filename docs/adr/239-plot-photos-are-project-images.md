# ADR-239 · A plot project's photos are its project images

- Status: Accepted. Owner in chat, 7 Dec 2026: "if a builder is creating a project for plot there wont be any elevation or floor plan, so only ask for plot photos and show it in the project photos on the project page"; chose to move the two live plot projects' photos by a migration, run with the release.
- Date: 2026-12-07
- Related: ADR-088 (the project form's media groups), ADR-238 (superseded by this), ADR-232 (projects in the home rows)
- Class: C2 (a migration; a change to the approved project form)

## Context

The form asked every project for four image groups, and a plot's photos went in "Plot images" (`projects.plot_images`). No page read that group. ADR-238 made the project page read it and draw a separate "Plot photos" section, but the gallery, the cover of the project's card in the home rows, in search and in the AI chat all come from the project images, so a plot project still had no cover and no gallery. A plot has no floor plans and no elevations, so asking for them is noise.

## Decision

1. **The form asks a plot for its photos only.** For a project whose property type is plot, the Media section shows "Plot photos" and the brochure (and the video links). The group is the project's images: the first photo is the cover, up to 20, and everything that reads `images` (the gallery, the cards, search, the AI chat, the sitemap and the structured data) shows them with no further change. Floor plans, elevations and the old Plot images group are not shown for a plot. Any other project is asked for project images, floor plans, elevations and the brochure as before, and never for plot images.
2. **Hidden groups are left out of the form, not emptied.** Their files stay stored and are sent back unchanged on a save, so a builder who changes a project's type loses nothing. Only plot is treated this way; vacant land (a commercial type) keeps its groups.
3. **The separate "Plot photos" section of ADR-238 is removed** from the project page and from the Explore project sheet, and `public_project()` stops giving `plot_images`.
4. **One migration (`20261207120000`) moves the live data**: for every plot project, `plot_images` is added after `images` (up to 20) and emptied. Only the lists of paths change; no file moves, since both lists point into the same bucket and the project's own folder. It runs as the database owner, so a moved project stays approved, published and featured. It is safe to run twice. The same statement also fixes a database that the owner updated by hand first.
5. The server still accepts `plotImages` on a save and the column stays, so nothing already sent or stored breaks.

## Consequences

- Tests: `supabase/tests/plot_photos_in_project_images.test.sql` (8 checks: order, the limit of 20, nothing else touched, the project stays live, the read no longer gives `plot_images`; it replaces the 4 checks of ADR-238's test); unit tests for which groups a type hides, for the media component's `hide` option and for the form (a plot's tiles, an upload into the project's folder).
- Production has two live plot projects (Shree Balajee Garden, Shanmuga nagar) with 10 photos each in `plot_images`; after the migration they show them as their gallery. One live apartment project also holds plot images: they are not moved (it is not a plot) and are now hidden in its form, still stored.
- The words "Plot photos" and "The first photo is the cover." are the owner's, from the same chat (the label was approved on 7 Dec 2026; the hint repeats the project images' hint).
- Rollback: copy the last paths of `images` back to `plot_images` for plot projects, and re-create `public_project()` from `20261207100000`, in a new migration. Nothing is dropped.
- Production: the migration reaches production only through the release workflow, together with `20261206120000` and `20261207100000` if those have not run yet.
