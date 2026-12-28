import type { LabEntry } from "../types";
import { PropertyCardDemo, PropertyCardListDemo } from "./domain-demos";
import { CompactCardsDemo } from "./domain-demos-compact";
import { AgentCardDemo } from "./domain-demos-agents";
import { DeveloperCardDemo, LocalityTileDemo, ProjectCardDemo } from "./domain-demos-places";
import {
  EnquiryCardDemo,
  EnquirySheetDemo,
  PriceCardDemo,
  StickyMobileBarDemo,
} from "./domain-demos-enquiry";
import { FilterRailDemo, FilterSheetDemo } from "./domain-demos-filters";
import { ProjectFilterRailDemo, ProjectFilterSheetDemo } from "./domain-demos-project-filters";
import { PropertyGalleryDemo } from "./domain-demos-gallery";
import {
  ConversationalHeroDemo,
  HomeCardSectionsDemo,
  HomeHeroDemo,
  HomeSectionsDemo,
} from "./domain-demos-home";
import { ResultsBarDemo, ResultsBodyDemo, ResultsScreenDemo } from "./domain-demos-results";
import { PhotoUploaderDemo } from "./photo-uploader-demos";
import { PropertyPageDemo } from "./domain-demos-property";
import { NearbyDemo } from "./domain-demos-nearby";
import { PlaceSuggestionsDemo } from "./domain-demos-place-suggestions";
import { HomeSearchBarDemo } from "./domain-demos-search";
import {
  CategoryCardDemo,
  CtaBandDemo,
  ScrollRowDemo,
  SectionHeadDemo,
  ValueCardDemo,
} from "./domain-demos-sections";

/**
 * The organisms that appear only inside the screens (S4-T01). The five approved boards do not show
 * them; their look is in the search, property, projects and home screens, which this board mirrors.
 */
export const DOMAIN: LabEntry[] = [
  {
    id: "property-card",
    name: "Property card, grid",
    description:
      "One home: picture, For sale or For rent and the label, price, title, place and facts, with the heart and Compare. Hover, saved, chosen, disabled, no picture, no details, long text and loading.",
    sources: ["domain/property-card.tsx", "domain/property-card-controls.client.tsx"],
    Demo: PropertyCardDemo,
  },
  {
    id: "property-card-list",
    name: "Property card, list",
    description:
      "The list layout puts the picture beside the text when the card's own box is wide enough (a container query) and stacks below that.",
    sources: [],
    Demo: PropertyCardListDemo,
  },
  {
    id: "compact-cards",
    name: "Compact cards",
    description:
      "The home and project cards as one row about 5.5 rem tall, for the AI chat's cards page: a 5 rem picture, price, title, BHK and area, locality, one badge, the heart and Compare. Saved, chosen, no picture, long text, six on one screen and loading. Also the mini cards (two to a row) of the phone and tablet cards page.",
    sources: [],
    Demo: CompactCardsDemo,
  },
  {
    id: "project-card",
    name: "Project card",
    description:
      "One new-build project: picture with the Prime and status badges and, for a featured project, a blue tick (Verified) at the bottom right, developer in copper capitals, name, place, price range and BHK sizes. Hover, no picture, no details, long text and loading.",
    sources: ["domain/project-card.tsx"],
    Demo: ProjectCardDemo,
  },
  {
    id: "developer-card",
    name: "Developer card",
    description:
      "A developer's monogram in green, copper or sand, name, project count, introduction and two project thumbnails. Only a name, long text, a missing picture and loading.",
    sources: ["domain/developer-card.tsx"],
    Demo: DeveloperCardDemo,
  },
  {
    id: "agent-card",
    name: "Agent card",
    description:
      "A recommended agent: photo (initials when missing) across a tinted band, name, tagline, years of experience, live listings, up to three localities, a contact control slot and a link to their page. Missing facts are left out; long text is cut; hover lifts the card; loading.",
    sources: ["domain/agent-card.tsx"],
    Demo: AgentCardDemo,
  },
  {
    id: "locality-tile",
    name: "Locality tile",
    description:
      "A tinted tile linking to one locality, in the five tints of the UX, with an optional subtitle. Hover lift, no subtitle, a long name and loading. The tints use the nearest palette tokens.",
    sources: ["domain/locality-tile.tsx"],
    Demo: LocalityTileDemo,
  },
  {
    id: "home-search-bar",
    name: "Home search bar",
    description:
      "The home page search box (ADR-150): one box and the Search with AI button, which opens the chat with the words as its first message. Empty, filled with long text, and the keyword search shown while AI search is off.",
    sources: ["domain/home-search-bar.client.tsx"],
    Demo: HomeSearchBarDemo,
  },
  {
    id: "place-suggestions",
    name: "Place suggestions",
    description:
      "The panel under the results filters' Locality box (UX addendum ADD-07, ADR-131): place rows with the typed letters marked and the address under the name, a loading skeleton, a note before three letters, no places found, suggestions unavailable and too many searches (the last three with a keyword row where it helps). Drawn open.",
    sources: ["domain/place-panel.tsx"],
    Demo: PlaceSuggestionsDemo,
  },
  {
    id: "nearby-homes",
    name: "Nearby homes",
    description:
      "What a place search adds (ADR-131): the Search within choice (2, 5, 10, 15 km) in the filter rail, the place search box in the rail, the distance on each card (exact and approximate), and the Also near section with homes from the wider circle in grid and list layout. Drawn from existing parts for approval.",
    sources: ["domain/nearby-section.tsx"],
    Demo: NearbyDemo,
  },
  {
    id: "filter-rail",
    name: "Filter rail",
    description:
      "The filter panel beside the results on a wide screen: Looking to, locality, property type, bedrooms (Any and 1 to 4), maximum budget and Clear all. Filled, nothing set, Rent and a locality that is not in the list.",
    sources: ["domain/filters.tsx"],
    Demo: FilterRailDemo,
  },
  {
    id: "filter-sheet",
    name: "Filter sheet",
    description:
      "On a phone, the Filters button (with the count of filters set) opens a bottom sheet with the same fields plus Sort by, Clear all and Show N homes. The button with and without a count, and the open sheet drawn for comparison.",
    sources: [],
    Demo: FilterSheetDemo,
  },
  {
    id: "project-filter-rail",
    name: "Project filter rail",
    description:
      "The filter panel of the projects page beside the list on a wide screen (WEB-BL-019): a name search (project or builder), area (zones first, then only areas that have projects), property type, bedrooms (Any and 1 to 4), maximum budget and status, with Clear all. Filled, nothing set and an area that has no project now.",
    sources: ["domain/project-filters.tsx"],
    Demo: ProjectFilterRailDemo,
  },
  {
    id: "project-filter-sheet",
    name: "Project filter sheet",
    description:
      "On a phone, the Filters button of the projects page (with the count of filters set) opens a bottom sheet with the same fields, Clear all and Show projects. The button with and without a count, and the fields inside the sheet drawn for comparison.",
    sources: [],
    Demo: ProjectFilterSheetDemo,
  },
  {
    id: "section-head",
    name: "Section head",
    description:
      "The title row above a homepage section: the heading, an optional line under it and a link or buttons at the right. With a link, with a line, with an emphasised word and with a long title.",
    sources: ["domain/section-head.tsx"],
    Demo: SectionHeadDemo,
  },
  {
    id: "category-card",
    name: "Category card",
    description:
      "A tinted card with an icon, a title, a line and a copper arrow that leads to one way of browsing (Highlighted, Prime, Budget, By locality). The four tints, hover lift and a long text. The tints use the nearest palette tokens.",
    sources: ["domain/category-card.tsx"],
    Demo: CategoryCardDemo,
  },
  {
    id: "value-card",
    name: "Value card",
    description:
      "One reason to use findsprop: a green icon square, a bold title and a sentence, on a white card. Three in a row, and a long text.",
    sources: ["domain/value-card.tsx"],
    Demo: ValueCardDemo,
  },
  {
    id: "cta-band",
    name: "Call to action band",
    description:
      "The teal banner at the foot of the homepage with a title, a line, a white button that leads to Post property and a tilted preview of a listing with a Live badge. With and without the line.",
    sources: ["domain/cta-band.tsx"],
    Demo: CtaBandDemo,
  },
  {
    id: "scroll-row",
    name: "Scrolling row",
    description:
      "A titled row of cards that scrolls sideways, with Previous and Next buttons from 768 px (disabled at the ends) and swiping on a phone. Six cards, and one card only.",
    sources: ["domain/scroll-row.tsx"],
    Demo: ScrollRowDemo,
  },
  {
    id: "home-hero",
    name: "Home hero",
    description:
      "The top of the homepage: the headline (the region's name in copper when the site content has one), the line under it and the search bar, on faint green arches. With and without the copper word and the line, and a long headline.",
    sources: ["domain/home-hero.tsx"],
    Demo: HomeHeroDemo,
  },
  {
    id: "conversational-hero",
    name: "Conversational hero",
    description:
      "The Conversational homepage hero the super admin can choose (ADR-177): a prompt pill, the headline, a centred joined search bar with a running teal light, typed sample requests and suggestion chips, three trust lines and the sponsored strip rising in last. With everything, and bare.",
    sources: ["domain/conversational-hero.tsx"],
    Demo: ConversationalHeroDemo,
  },
  {
    id: "home-sections",
    name: "Homepage sections",
    description:
      "The static sections of the homepage as the page builds them: Explore by locality (the curated places as tinted tiles), Browse by what matters, Why findsprop and the banner, each a labelled region with the page's spacing, and the darker band tone. The grid columns are 2, 3 and 5 for tiles, 1, 2 and 4 for category cards, and 1 and 3 for value cards.",
    sources: ["domain/home-section.tsx", "domain/section-grid.tsx"],
    Demo: HomeSectionsDemo,
  },
  {
    id: "home-card-sections",
    name: "Homepage card sections",
    description:
      "The two homepage sections that show cards in a grid: Resale and rent (property cards, 1, 2 and 3 across, with View all) and New launches from developers (developer cards on the darker band, with the line under the title and See all projects). Newest on findsprop is the Scrolling row.",
    sources: [],
    Demo: HomeCardSectionsDemo,
  },
  {
    id: "property-gallery",
    name: "Property gallery",
    description:
      "The photos of one home: the picture with Previous and Next, the count and a strip of thumbnails from 768 px; swipe and dots on a phone, where the picture runs edge to edge. Six photos with badges, starting on another photo, one photo, no photo, a photo that fails to load, twelve photos and loading.",
    sources: ["domain/property-gallery.tsx"],
    Demo: PropertyGalleryDemo,
  },
  {
    id: "price-card",
    name: "Price card",
    description:
      "The price of one home in the sticky column of the property page: the tags, the large price and the price per square foot. Sale with and without the price per square foot, rent, no tags and loading.",
    sources: ["domain/price-card.tsx"],
    Demo: PriceCardDemo,
  },
  {
    id: "enquiry-card",
    name: "Enquiry card",
    description:
      "Where a visitor contacts the owner, in each of its states: signed out (sign in or create an account), the form (name, phone, email and message with its counter), errors, send failed with the typed values kept, sending, loading, sent, and long text. Static states: it sends nothing.",
    sources: ["domain/enquiry-card.tsx"],
    Demo: EnquiryCardDemo,
  },
  {
    id: "enquiry-sheet",
    name: "Enquiry sheet",
    description:
      "On a phone the Enquire button opens a bottom sheet with the name, the phone and a shorter message box. The real sheet, opened by a button, and the open sheet drawn for comparison.",
    sources: ["domain/enquiry-sheet.tsx"],
    Demo: EnquirySheetDemo,
  },
  {
    id: "sticky-mobile-bar",
    name: "Sticky mobile bar",
    description:
      "The bar pinned to the bottom of a phone on a property page: the price on the left and the one copper button on the right (a sign-in link, or Enquire for the sheet). Shown in the page here so it can be seen at every width; the real one is hidden from 1024 px.",
    sources: ["domain/sticky-mobile-bar.tsx"],
    Demo: StickyMobileBarDemo,
  },
  {
    id: "results-bar",
    name: "Results bar",
    description:
      "The bar above the results: the sort order, the grid and list choice (hidden on a phone), the Filters button below 1024 px, the applied filters as chips that can each be removed with Clear all, and the Show All, Highlighted, Prime, Budget choice. With four filters applied and with none.",
    sources: ["domain/results-bar.tsx"],
    Demo: ResultsBarDemo,
  },
  {
    id: "results-body",
    name: "Results grid and states",
    description:
      "The body of the results page: the cards as a grid (1, 2 or 3 across by the width of the results area) or a list, loading in both, Show more with its count (default, loading, complete and at the 120-home cap), no match (with and without the AI link) and a failed load with Try again.",
    sources: ["domain/results-list.tsx"],
    Demo: ResultsBodyDemo,
  },
  {
    id: "results-page",
    name: "Results page",
    description:
      "The whole results page below the header, with sample homes: the breadcrumb, the heading with the place in copper, the count, the filter rail from 1024 px and the Filters button below it, the bar with the applied filters, and the cards. Default with filters, and a failed load with the filters kept (the list view and the no-match state are under Results grid and states). Nothing here navigates.",
    sources: ["domain/results-bar.tsx", "domain/results-list.tsx", "domain/filters.tsx"],
    Demo: ResultsScreenDemo,
  },
  {
    id: "property-page",
    name: "Property page",
    description:
      "The whole property page below the header, with sample homes: the breadcrumb, the gallery with its tags, the title and place, At a glance, About this home, the amenities, and beside them the price card and the enquiry card. A full listing for a visitor who is not signed in (the gate), a sparse listing for one who is (the form with Send switched off until enquiries can be sent: long title, one photo, details left out and a note saying so), loading, and not found. Nothing here navigates or sends.",
    sources: ["domain/price-card.tsx", "domain/enquiry-card.tsx", "domain/property-gallery.tsx"],
    Demo: PropertyPageDemo,
  },
  {
    id: "photo-uploader",
    name: "Photo uploader",
    description:
      "The photo step of posting a property (S6-T01): the drop area, the list of photos with a small picture, a progress bar and the step name, the cover tag on the first saved photo, refusals with their reasons, the full state at six photos and the session-ended notice. The last specimen is live: this browser makes the chosen photo smaller and removes its camera data, and the server's own checks are run on the result (nothing is uploaded). The words are not approved yet.",
    sources: [
      "domain/photo-uploader.tsx",
      "patterns/upload-zone.tsx",
      "domain/session-ended-alert.tsx",
    ],
    Demo: PhotoUploaderDemo,
  },
];
