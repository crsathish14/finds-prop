# ADR-039 · Domain organisms and the Design Lab's Domain board

- Status: Accepted
- Date: 2026-11-03
- Related: ADR-020, plan 04 section 7 and 7.2, roadmap S4-T01, R-DS-02, R-DS-03, R-FE-12, R-FE-20

## Context

S4-T01 builds the organisms that appear only inside the screens: the property, project and developer cards, the locality tile, the search card and filters, the gallery, the sticky mobile bar and the enquiry card. The five approved design-system boards do not show them, and the Design Lab has one board per approved UX board (ADR-020). Their approved look is inside the `search`, `property`, `projects` and `home` screens. The owner approved the plan on 3 Nov 2026.

## Decision

- **Where they live:** `src/components/domain/`, a layer beside `ui`, `patterns` and `layout`. The registry test and the spec-header test now include it, so a component there without a Design Lab entry or a specification header fails.
- **The Lab:** a sixth board, **Domain** (`/design-system/domain`), mirrors the `search` screen (the test needs one existing screen file; the board summary names the others). Entries are added with each component. Its screenshot baselines are made by the Linux CI runner and added in their own commit, after the owner compares them with the UX render (R-TEST-06).
- **No data, no state:** each organism takes plain props and slots, and fetches nothing. The page or a feature island wires saving (S5-T01), compare (S4-T02), search and URLs (S4-T04), places (S4-T05) and enquiries (S5-T03). The heart and Compare controls are separate client components passed in as slots, so the card itself stays a server component.
- **Pictures:** `next/image` with `fill`, a `sizes` for the card's column and a fixed ratio. `next.config.ts` allows the public Supabase storage paths (`*.supabase.co`, and the local stack on 127.0.0.1:54321). A missing or failed picture shows the illustrated tile. The Lab uses drawn SVG tiles in `public/design-lab/listings`, never photographs.
- **List layout:** chosen by a prop and collapsed by a container query on the card's own width, not the screen width (plan 04 section 11, item 2).
- **Proposed items stay unbuilt:** the grid and list toggle, active filter chips, Show more on search, the sponsored banner inside results and the locality filter on Projects.
- **Wording:** visible text comes from `en.json` under `domain.*`; text that depends on dates or on several facts (how long ago a home was listed, the list summary) is passed in already translated by the page, so no date or sentence rule is invented here.

### Project card, developer card and locality tile (second pull request)

The owner approved this plan on 4 Nov 2026.

- **Loading:** each has a skeleton with the same box (`ProjectCardSkeleton`, `DeveloperCardSkeleton`, `LocalityTileSkeleton`). The UX shows a loading state for the project card only; the other two follow the property card's pattern, at the owner's request.
- **Colours:** the UX hard-codes the five tile tints and the sand monogram. These use the nearest palette tokens and no new token was added. Tints 1 and 2 and the green and copper monograms match the UX exactly. Tint 3 ends at sand 200 (the UX ends at a slightly darker sand), tint 4 uses the same colours as tint 1 (the UX's are nearly the same), tint 5 runs from copper 100 to sand 100 (the UX is a warmer straw), and the sand monogram's text is the neutral grey-green (the UX uses a brown). The owner compares the rendered boards with the UX.
- **Developer logo:** the database stores a logo link, but the UX never shows one: the developer card uses a monogram. The card shows the monogram only. Showing logos needs a design for the logo (size, crop, broken link) and a decision on loading pictures from any web address, since `next.config.ts` allows only our own storage.
- **Where the tile list comes from:** the tile takes its name, link and subtitle as props. The curated list of localities (ADD-11, still Proposed) is not part of this change.
- **Small differences from the UX:** the project name uses the display heading size (19 px on a phone, 22 px from the desktop width; the UX is 22 px everywhere); spacings use the 4 px scale; the tile's corner radius is 18 px (the UX 20 px).

### Search card (third pull request)

The owner approved this plan on 4 Nov 2026. The filter rail and sheet follow in their own pull request.

- **Controlled by the page, no address logic:** the card keeps only what the visitor has chosen and calls `onSearch({ intent, locality, propertyType, bedrooms, maxBudget })`. The page (S4-T04) turns the values into the results address, as `frontend.md` says (the search form has no submit action). The same applies to the links: "New projects", "Describe it in words" (drawn only when the page gives the link, so AI search off leaves no trace), the Popular localities and the two Quick picks are all given by the page.
- **Locality:** the existing Combobox (ADR-037) with the suggestions the page supplies (the twelve Chennai localities of the approved UX for now, one letter is enough). The place search of ADD-07 is still Proposed and is not built; it can replace the list later without changing the card, since the card only passes the typed text to the page. Combobox gained two optional props, `icon` and `inputClassName`, so the card can show a pin and draw the box itself; without them it is unchanged. Enter in the locality box searches unless that Enter picked a suggestion (cmdk otherwise swallows it).
- **Choices in one place:** `src/config/search-options.ts` holds the kinds of property, bedrooms 1 to 4 and the budget steps (sale: 50 L, 75 L, 1 Cr, 1.5 Cr, 2 Cr, 3 Cr; rent: 15,000, 25,000, 40,000, 60,000, 1 L, as drawn in the UX and confirmed by the owner). The filter rail and sheet will use the same lists. Switching Buy and Rent keeps the budget only if the new list has the same amount, otherwise it goes back to Any.
- **Layout answers to the card's own width:** the UX breaks at 640, 768 and 1024 px of screen width, and 640 is not a declared breakpoint (plan 04 section 10), so the card uses container queries on its own width instead. Under 576 px it is the phone layout. From 576 px the tabs and the AI link share a row, the locality and Search share a row and the chips show (the UX's 640 and 768 px layouts are one here, which also gives the stacked card at about 650 px on the homepage the UX's two-row layout). A wide card joins everything into one bar from 896 px (the UX's 1024 px screen).
- **Small differences from the UX:** the "Any ..." values are in the muted text colour (the UX uses a lighter one that is below the contrast limit); spacings use the 4 px scale (UX 10, 14 and 58 px become 8 px on a phone and 12 px from 576 px, 16 px and 56 px); the field text is 14 px on a phone and 16 px from 576 px. On a phone the labels are set with no letter-spacing and the chevron is 12 px, so the longest label (Bedrooms) never touches its chevron: measured clear down to a 360 px screen. When the card is narrower than 320 px (a 320 px screen) the tabs get tighter padding so they fit, and the chevrons move to the value row so nothing scrolls sideways; the values then truncate more.
- **Chips:** Popular and Quick picks are links (the UX draws links too); up to four Popular on a wide card and three on a stacked one, as in the UX. Without any, the row is not drawn. They are hidden below 576 px of card width.
- **Not built:** the place search and its attribution (ADD-07), the curated list behind Popular (ADD-11), the keyword-search rule for text that is not a locality (to confirm in the UX), and the swap of the hero stand-in in the Design Lab previews (the hero change of S4-T06).

### Filter rail and filter sheet (fourth pull request)

The owner approved this plan on 4 Nov 2026 (it was the second half of the search card plan).

- **One set of fields:** `FilterFields` (Looking to, locality, kind of property, bedrooms, maximum budget, and Sort by in the sheet) is used by both the rail and the sheet, so they cannot differ. They are controlled by the page: values in, the whole new set out, no address logic (S4-T04).
- **Rail:** a card of fields in which every change is reported at once, with Clear all. It is a complementary landmark named by its heading. The page decides where it sits (sticky, from 1024 px); it does not hide itself, so the Design Lab can show it at every width.
- **Sheet:** the "Filters" button (with the count of filters set, and the name "Filters, 4 applied") opens the shared bottom Sheet. Choices are kept in a draft and applied only by "Show N homes"; closing the sheet any other way drops them. "Clear all" in the sheet resets the draft and leaves it open. The count in "Show N homes" and a way to follow the draft (`onDraftChange`) are given by the page; with no count it says "Show homes", and "Show 1 home" for one.
- **Not in the UX, so decided here (the owner can change them):** "Clear all" resets every filter, Looking to included, and leaves the sort order alone (first built keeping Looking to, which contradicted `frontend.md` 6.1 rule 3; corrected in the search address change); the button's count is the four filters locality, kind of property, bedrooms and budget, as in the UX's example (4 for Velachery, Apartment, 3 BHK and up to 1.5 Cr). With Looking to set to All the budget list is the sale list, as drawn in the UX, which compares a sale cap with rents; S4-T04 decides what a budget means with no listing type.
- **Locality is a dropdown, as drawn:** "All of the city" (words given by the page, since the region wording is undecided, DEC-14) and the localities the page supplies. A locality that is not in the list is added to it, so the box never shows a different one. The place search of ADD-07 (Proposed) can replace the dropdown later.
- **Bedrooms:** one value, as toggle buttons in a labelled group: Any, 1, 2, 3, 4. The chosen one is filled and has no tick, as the UX draws it (the shared Chip's tick style is not used here); each is named "3 BHK" for a screen reader.
- **Small differences from the UX:** the panel's corner radius is 18 px (UX 20 px), the gap between fields is 20 px (UX 18 px), "Clear all" is a ghost button rather than a link, and the sheet uses the shared Sheet, so its title row has a rule under it and its buttons sit in a footer with a rule above (the UX has neither).
- **No loading state:** the fields are static (the page gives them their lists), so there is nothing to show while loading.
- **Not built:** the results bar (sort at the right, grid and list toggle, active filter chips, label pills), which belongs to S4-T04, and the place search.

### Home hero (second step of the homepage, S4-T06)

The owner approved the plan on 4 Nov 2026 ("all recommended"): four steps, the hero second. The step makes the real homepage top: the headline, the line under it and the search card, joined to the results address (ADR-040).

- **`HomeHero`** (`components/domain`) is the "Search Desk" layout without a sponsor strip: the headline (the page's h1), the line under it, and the search card as `children`, on three faint green half-circles drawn at each side (SVG, cropped, never squeezed). It holds no words; the page passes them. The sponsor strip joins under the card in S4-T07, which also builds the "Split" layout, so a site content setting of `split` shows this layout for now.
- **The words** (`buildHero` in `features/site`, decided with the owner): a headline written in the site content is shown as given, with no copper word (the site cannot know which word it would be); otherwise the catalogue's "Find the place that fits your life." which, when the site content names a region, becomes "... in {region}." with the region in copper (display-size text, so it passes the large-text contrast limit); the line under it is the site content's or "Shortlist, compare and enquire directly." An empty or blank setting counts as no setting. The default names no place (DEC-14). The site content's eyebrow has no place in this layout (the UX draws one only in the Split layout), so it is not shown yet.
- **The shared `TitleWithEmphasis`** (from the error screen, now in `ui/heading.tsx`) sets the named part of a title in italic copper; a second screen needed it (R-DS-02).
- **The card's extra prop:** `SearchCard` gained `localityDebounceMs` (default 300 ms, as before). The home page's suggestions are a local list, so it sets 0: with a pause, an Enter pressed straight after typing text that matches nothing would pick a suggestion left over from the shorter text instead of searching what was typed.
- **Small differences from the UX:** the headline is balanced and held to a width instead of broken by hand after "fits"; the line is 16 px on a phone (UX 15 px); the gaps follow the 4 px scale (UX 10 px and 22 px become 8 and 12 px, and 16 and 24 px).
- **Design Lab:** the hero previews use the real search card in place of the "built in Stage 4" stand-in, so their pictures change.

### Section building blocks (third step of the homepage, S4-T06)

The owner approved the plan on 4 Nov 2026 ("all recommended"): four steps, the building blocks third. This step adds the pieces the homepage sections are made of and puts them on the Domain board; the sections themselves, with their data, are the fourth step.

- **Five blocks, all in `components/domain`:** `SectionHead` (the title row: heading, an optional line under it and an action at the right), `CategoryCard` (the "Browse by what matters" card), `ValueCard` (the "Why Find Prop" card), `CtaBand` (the green post-a-property banner) and `ScrollRow` (a titled row of cards that scrolls sideways). The page passes every word, already translated, so the page owns the wording. The only words in `en.json` are the scroller's Previous and Next.
- **Reuse:** the heading is the shared `Heading`, the link at the right is the shared `Link variant="arrow"`, the scroller's buttons are the shared `IconButton`, and the banner's button is the shared copper `Button`. The locality tiles of "Explore by locality" are the existing `LocalityTile`.
- **`ScrollRow`** is the only block with client code (it needs the scroll position). The cards go in a list, one item each, so a screen reader hears "list, 8 items". It scrolls by 80% of what is showing, instantly under reduced motion. It is left out, title and all, when it has no cards (an empty section leaves no gap). The first card lines up with the page's side padding and the row runs to the screen edge, as the UX's CSS says (padding and negative margin of one gutter).
- **Not in the UX, so decided here (the owner can change them):** Previous and Next are **disabled at the ends** (the UX draws only the enabled state), the same as the gallery arrows; they are hidden on a phone, as drawn, where the visitor swipes. The copper italic words of "Why Find Prop" are an `emphasis` prop of `SectionHead` in the **copper text colour**, not the fill copper of `Heading.Em` (which is documented for display and h1 sizes only): the Design Lab's accessibility scan found the fill copper below 4.5 : 1 at the 23 px phone size of an h2 (about 4.2 : 1 in the UX itself). The arrow on the category card is **white** on the copper dot; the UX draws it green (about 1.7 : 1 against the copper), a leftover of a style shared with the Search button.
- **Small differences from the UX:** spacing uses the 4 px scale (the card padding of 22 px is 24 px at the sides and 20 px above and below; the gap under a section title is 16 px on a phone, UX 18 px; the banner's side padding is 40 px, UX 48 px); the banner and cards use the 24 px corner token (the banner is 28 px in the UX); card titles use the 19 to 21 px heading step (UX 22 px) and the value card's sentence is 14 px (UX 15 px). The tints are the nearest palette tokens, the fourth category tint matching the second.
- **One copper button more:** the banner keeps its copper button as drawn, so the homepage has two (this one and Search). The owner approved this on 4 Nov 2026; no automated check enforces one per page.
- **Loading:** none of the five holds data, so none has a skeleton; the cards inside the scroller bring their own.

### Homepage sections, the static part (fourth step, S4-T06)

The owner approved the plan on 4 Nov 2026 ("all recommended"). The sections that need no data come first; Featured homes, New launches and Newest follow with the data of ADR-041.

- **Two layout pieces** (`components/domain`): `HomeSection` (a labelled region with the page's spacing: 36, 52 and 64 px, or the tight 24 and 32 px, and the darker band tone for New launches) and `SectionGrid` (the columns: tiles 2, 3 and 5; category cards 1, 2 and 4; value cards 1 and 3). The UX changes columns at 640 px, which is not a breakpoint of this site, so 768 px is used and its 14 px gaps are 16 px.
- **Four server sections** (`features/home/sections.tsx`), each a labelled region built from the pieces above and the blocks of the third step: **Explore by locality** (a tile for each curated locality, each leading to the homes around that place; the "See all localities" link leads to the results page; **all** curated localities are shown, up to the 30 the settings allow, so the content team's list is the limit; there is **no line under the name** because the UX's "Apartments · Villas" needs a count for each locality, which nothing provides yet; **not drawn at all when no locality is curated**), **Browse by what matters** (Featured, Prime and Budget lead to the homes with that label; By locality leads to the results page; its line names the region when the site content has one and names no place otherwise, DEC-14), **Why Find Prop** (the UX's three reasons, with the brand name from the site content) and the **banner** (leads to Post property; left out when that route is switched off, as the header's button is).
- **The switches** (BR-82): `showDiscovery` is Explore by locality, `showProjectTypes` is Browse by what matters, `showWhyUs` and `showCta` are as named. A section switched off or with nothing to show is not rendered, so no region and no gap is left (FR-PUB-05). The page only composes.
- **`SectionHead`'s emphasis** is now part of the title, as in the hero and the error screen: "Why {brandName}" is one message, so the word order can change in another language, and the page text can be checked against the message catalogue. `CtaBand` gained an optional `id` so the section around it is named by its title.
- **Not decided by the UX, so decided here (the owner can change them):** all curated localities are tiles (not only the first five of the UX's picture), and there is no line under a tile name.
- **Design Lab:** a "Homepage sections" entry shows the four sections as the page builds them, with sample words, and the darker band tone.

### Homepage card sections (fifth step, S4-T06)

The last step of the homepage plan the owner approved on 4 Nov 2026: the three sections that show data from ADR-041. With them the homepage has all seven sections of the UX, in its order: Explore by locality, Featured homes, New launches from developers, Browse by what matters, Newest on Find Prop, Why Find Prop and the banner.

- **Three server sections** (`features/home/card-sections.tsx`), each reading one cached read of ADR-041 and mapping the rows with `toPropertyCard` and `toDeveloperCard`: **Featured homes** (six property cards in a grid, "View all" leads to the homes with the Featured label), **New launches from developers** (three developer cards on the darker band, with "Approved and published projects only." under the title and "See all projects" leading to `/projects`) and **Newest on Find Prop** (eight property cards in the scrolling row).
- **Switches:** `showFeatured` switches Featured homes off. New launches and Newest have **no switch of their own** (the owner decided this on 4 Nov 2026): they appear when there is something to show. **A section with nothing to show is not rendered**, so no region and no gap is left (FR-PUB-05); this covers a failed read too, since a failed read gives no rows (ADR-041).
- **No Save or Compare on the cards yet:** the cards are drawn without the heart and the Compare checkbox that the UX shows, until saving and comparing exist (S5-T01, S4-T02); the owner decided this in the plan.
- **Amended 23 Nov 2026 (owner's request): `ScrollRow` is now an Embla carousel with a progress bar.** The native `overflow-x` row with CSS snap moved in jerks under a mouse wheel or trackpad. The row is now an Embla carousel (already a dependency, see ADR 038) in free-drag mode: drag, flick, the buttons (one screenful) and the mouse wheel or a trackpad swipe all ease the same way. While the pointer is over the row the wheel moves it (down moves right); at an end the wheel goes on to the page, as `develop` already had it. The scrollbar is replaced by a thin progress bar that starts 15% full and fills as the row reaches its end; it is decorative (`aria-hidden`) and hidden when everything fits. The gutter at the far end is the last card's margin, because Embla reads the end gap from there. The UX did not draw the bar; the owner asked for it.
- **`SectionGrid` gained the "cards" variant** (1 column, 2 from 768 px, 3 from 1100 px, 20 px gap), and `ScrollRow` an optional `id` so the section around it is named by its title.
- **A home can be in both Featured homes and Newest** (the UX removes nothing); noted in ADR-041.
- **Design Lab:** a "Homepage card sections" entry shows Featured homes and New launches with sample data; Newest is the Scrolling row entry.

### Property gallery (fifth pull request of S4-T01, first half of PR D)

The owner approved the plan for PR D on 5 Nov 2026 ("all recommended"): two pull requests, the gallery first, then the enquiry card with the price card, the sticky mobile bar and the enquiry sheet.

- **One mechanism for every width:** the photos are slides in a row that scrolls sideways and snaps (CSS scroll-snap, no dependency). On a phone the visitor **swipes** it (the UX's interaction specification says "Phones: swipe, dots", and its CSS hides the arrows and thumbnails there); from 768 px Previous, Next, the thumbnails and the arrow keys move the same row with a smooth scroll. The photo showing is read from the scroll position, so a swipe, a press and a key all agree; while a press is scrolling to a photo, the photos in between are not counted as chosen.
- **The plan's first draft left swipe out; that was a misreading and is corrected here:** without it a phone, where the arrows are hidden, could never leave the first photo.
- **From the UX:** 16 : 10 with 24 px corners and the badges over the top left (the page supplies them); the count "2 / 6" at the bottom right; thumbnails six to a row, the current one ringed; dots on a phone; 4 : 3 and edge to edge on a phone (`bleed`, on by default); one photo hides the strip, the arrows and the dots (and here the count, since "1 / 1" says nothing); no photo, or a photo that fails to load, shows the illustrated tile (the property card's cover); a loading skeleton of the same box.
- **Accessibility:** a carousel named Photos with slides "2 of 6", only the photo showing exposed to a screen reader; the picture area takes focus (it scrolls) and the left and right arrow keys change the photo; thumbnails are buttons named "Photo 3: Kitchen" (or "Photo 3"); the count is a polite live region; motion is instant under reduced motion.
- **Not in the UX, so decided here (the owner can change them):** Previous and Next are **disabled at the ends** (the same as the scrolling row's); a one-photo gallery shows **no count**. **Not built, because the UX does not draw them:** a full-screen viewer and zoom.
- **Small differences from the UX:** the current thumbnail's ring is an outline of 2 px with a 3 px gap (the UX box-shadow rings are not allowed by the style rules); the dots are 8 px apart (UX 6 px) and 7 px high; the count is 12.5 px type (UX 13 px).
- **Design Lab:** a "Property gallery" entry shows six photos with badges, starting on another photo and not bleeding, one photo, no photo, a failing first photo, twelve photos and loading. The real-browser keyboard tests (arrow keys, thumbnails, the ends) are in `e2e/design-lab/keyboard.spec.ts`.

### Enquiry card, price card, sticky mobile bar and enquiry sheet (sixth pull request of S4-T01, second half of PR D)

The owner approved the plan for PR D on 5 Nov 2026 ("all recommended"). These are the screen states only: nothing here sends an enquiry (the enquiry action is Stage 5).

- **`EnquiryCard`** has the three views of the UX, chosen by the page: **signed out** (lock icon, "Contact the owner", a copper "Sign in to contact" link and a secondary "Create an account" link), **the form** (name and phone required; email and message optional; the message counter "0 / 1000", live and polite; one copper "Send enquiry" button) and **sent** ("Enquiry sent" with a "View my enquiries" link). The form also has the validation errors (each tied to its field, with an icon) and the **send-failed** alert above the form, with what was typed kept. It holds what was typed and hands it to the page on send (`onSubmit`); **Send is never disabled** (an empty form is handed over and the page says what is wrong); while `submitting` the button shows it is working and ignores clicks. **Errors that arrive after the form is shown move focus to the first field with one**; errors present from the start (the Design Lab) do not take focus.
- **The phone is a plain number of 6 to 15 digits**, as the UX draws it and as the `enquiries` table accepts it (`^[0-9]{6,15}# ADR-039 · Domain organisms and the Design Lab's Domain board

- Status: Accepted
- Date: 2026-11-03
- Related: ADR-020, plan 04 section 7 and 7.2, roadmap S4-T01, R-DS-02, R-DS-03, R-FE-12, R-FE-20

### The post-property banner: a preview of their listing (28 Dec 2026, WEB-BL-020)

The owner asked for a new look for the homepage's last banner and chose the design "preview of their listing". It replaces the ink banner with arches that the UX draws (`.ctaband`).

- **What it shows:** a teal banner with "Your property could be listed here", "Post it free. We review it, then it goes live.", a **white** button "Post your property free" and, at the right, a drawing of a listing card with "Your property" and "Your location" that stands on the bottom edge. The words are in `en.json` (`home.cta.*`). Where it leads and its switch (`showCta`) are unchanged.
- **The card is a drawing,** not a listing: screen readers skip it and it is not a link.
- **Card changed the same day** (the owner found it plain and chose between three sketches): it is tilted, shows a drawn house, a map pin by "Your location" and a "Live" badge (`home.cta.previewBadge`). No price or room counts.
- **One teal button per view** is now true of this banner: the button is white, so the earlier exception (ADR text above, "One copper button more") no longer applies.
- **Not in the chosen picture, so decided here (the owner can change them):** on a phone the card is below the button, still on the bottom edge; the button's focus ring is white.

## Consequences

- The Domain board's pages need new baselines each time an entry is added; each pull request needs a second push for them.
- Cards are tied to the shape of `search_properties()` through the page's mapping, not through types, so a change to that function is a change to one mapping function.
