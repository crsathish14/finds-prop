import type { LabEntry } from "../types";
import {
  BuilderFormDemo,
  BuilderLogoFieldDemo,
  BuilderTableDemo,
  SignInAddressDemo,
} from "./admin-builders-demos";
import {
  SubmissionDetailDemo,
  SubmissionsFiltersDemo,
  SubmissionsTableDemo,
} from "./admin-submissions-demos";
import { InsightsPanelDemo } from "./admin-insights-demos";
import { ElevationBoxDemo } from "./admin-elevation-box-demos";
import {
  ProjectFormDemo,
  ProjectSectionNavDemo,
  TagListFieldDemo,
} from "./admin-project-form-demos";
import {
  MediaGroupFieldDemo,
  PriceTrendsEditorDemo,
  ProjectMediaDemo,
} from "./admin-project-media-demos";
import { LeadsTableDemo, UnitFormDemo, UnitsManagerDemo } from "./admin-units-leads-demos";
import { LeadInboxFormDemo, LeadInboxTableDemo } from "./admin-lead-inbox-demos";
import { AdFormLinkFormDemo, AdFormsTableDemo } from "./admin-ad-forms-demos";
import { BuyerInterestListDemo } from "./admin-buyer-interest-demos";
import {
  ManagerDrawerDemo,
  ProjectsManagerDemo,
  ResponsiveTableDemo,
} from "./admin-managers-demos";
import { ListingQueueDemo, ListingReviewDemo, RejectDialogDemo } from "./admin-demos";
import { PlacesUsageDemo } from "./admin-places-usage-demos";
import { PlacePickerDemo } from "./admin-place-picker-demos";

/**
 * What the admin uses to review the listings owners post (S6-T04) and to invite and manage builders (S7-T05).
 * The board mirrors the admin listings screen (the queue with its tabs and filters, the review drawer and the
 * dialog that confirms a rejection) and the admin builders screen (the table, the invite and edit forms and the
 * address passed on after inviting), then the lists the admin and the builder share (S7-T01): the table that becomes
 * cards, the drawer for adding and editing a row, the Projects page in both modes, the Units page and its form, the Leads table, the form submissions (table, filters and details) and the Insights numbers.
 */
export const ADMIN: LabEntry[] = [
  {
    id: "listing-queue",
    name: "Listing queue",
    description:
      "The rows of the admin's listings page: a table from 1024 px of room and cards below that, each with the picture, title, owner, price, when it was submitted, its state and its buttons. Shown under the tabs and filters it sits in, with Show more, with highlighted, rejected (with its reason), sold, a very long title, a working button, and nothing to review.",
    sources: ["domain/listing-queue.tsx"],
    Demo: ListingQueueDemo,
  },
  {
    id: "listing-review",
    name: "Listing review",
    description:
      "The drawer where an admin reads one listing before deciding: every photo, the state, title, price and facts, the description, address and owner, and Approve and Reject fixed in the footer. A pending and a rejected listing, on a phone and on a desktop.",
    sources: ["domain/listing-review.tsx"],
    Demo: ListingReviewDemo,
  },
  {
    id: "reject-listing-dialog",
    name: "Reject listing dialog",
    description:
      "The one dialog that confirms a rejection and asks why, because the owner reads the reason. Empty, with an error, too long, and while rejecting; Cancel is read first and focus goes to the reason box.",
    sources: ["domain/reject-listing-dialog.tsx"],
    Demo: RejectDialogDemo,
  },
  {
    id: "builder-table",
    name: "Builder table",
    description:
      "The rows of the admin's Builders page: a table from 1024 px of room and cards below that, each with the company and its login email, the state (Active, Invited, Inactive), projects, leads, the last sign-in and its buttons, the Edit button and a menu (Edit details, Resend invitation for an invited builder, Deactivate or Activate). Shown with the page heading and New builder, an agent, a builder who has not signed in, a very long name and email, nothing yet, and the confirmation before deactivating.",
    sources: [
      "domain/builder-table.tsx",
      "patterns/dropdown-menu.tsx",
      "patterns/confirm-dialog.tsx",
    ],
    Demo: BuilderTableDemo,
  },
  {
    id: "builder-form",
    name: "Builder form",
    description:
      "The fields of the New builder and Edit details drawers: company, login email, type (builder or agent), contact person, phone, logo link, website and about, then the Developer spotlight group (tagline, year started, projects delivered). Empty, with an email that cannot be used, in edit mode (the login email cannot be changed) and while sending; the drawer opens from its button and, after Invite builder, shows the address to pass on.",
    sources: ["domain/builder-form.tsx", "patterns/sheet.tsx"],
    Demo: BuilderFormDemo,
  },
  {
    id: "builder-logo-field",
    name: "Builder logo",
    description:
      "The logo box of a builder's Company profile: the company's initials with no logo, the uploaded logo shown whole with Replace and Remove, uploading, and a refused picture with its message. The Developer Spotlight shows this logo.",
    sources: ["domain/builder-logo-field.tsx"],
    Demo: BuilderLogoFieldDemo,
  },
  {
    id: "sign-in-address",
    name: "Sign-in address",
    description:
      "The address an invited builder signs in at, with a Copy address button that says Copied for a few seconds. The invited person is also emailed this address, and the admin can pass it on too. A normal address and a very long one on a narrow card.",
    sources: ["domain/sign-in-address.tsx"],
    Demo: SignInAddressDemo,
  },
  {
    id: "responsive-table",
    name: "Responsive table",
    description:
      "The base of the lists in the admin and builder portals: one definition of the columns and rows draws a table from 1024 px of room and cards below that, each value under its word and the buttons at the foot. Shown wide, in a narrow area, and with a very long name.",
    sources: ["patterns/responsive-table.tsx"],
    Demo: ResponsiveTableDemo,
  },
  {
    id: "manager-drawer",
    name: "Manager drawer",
    description:
      "The side drawer where a row is added or edited: a title and a line, the form, and a footer with Cancel and the main button that stay in view while the form scrolls. The main button works for a moment when sending; a drawer that only shows something has one Close button.",
    sources: ["patterns/manager-drawer.tsx"],
    Demo: ManagerDrawerDemo,
  },
  {
    id: "projects-manager",
    name: "Projects manager",
    description:
      "The Projects page of the admin and of a builder in one component: the heading and Add project, the status tabs with counts, the search box, the list (a table, or cards on a phone) with a menu on each row, and the line under it. The admin sees the Builder column, a filter for builders and the moderation buttons (Approve, Reject, Publish, Unpublish, Feature); a builder sees a warning that edits go back for approval, and Edit and View live. Shown with every state of a project, a refused delete, a working button, a very long name, nothing yet, and the question before rejecting.",
    sources: ["domain/projects-manager.tsx"],
    Demo: ProjectsManagerDemo,
  },
  {
    id: "unit-form",
    name: "Unit form",
    description:
      "The fields of the Add unit and Edit unit drawer: unit number, floor, bedrooms, area, facing, price, state, the date it is available from and a link to its floor plan. Empty, with errors on three boxes, filled in, and while saving (every box off).",
    sources: ["domain/unit-form.tsx"],
    Demo: UnitFormDemo,
  },
  {
    id: "units-manager",
    name: "Units manager",
    description:
      "The Units page of a project, the same for the admin and for a builder: the heading and Add unit, the choice of project, a search for a unit number, the state chips, the list (a table, or cards on a phone) with Edit and Delete on each row, and the line under it. Shown with six units, a unit with nothing but a number and an area, a very long unit number, a unit being deleted, nothing yet, the drawer that opens from Add unit, and the question before deleting.",
    sources: ["domain/units-manager.tsx"],
    Demo: UnitsManagerDemo,
  },
  {
    id: "leads-table",
    name: "Leads table",
    description:
      "The people who enquired about projects, for the admin and for a builder: when, which project, what they asked for, name, phone (a call link), email, message and a box to change the lead's state, which is the only thing that can be changed. A table from 1024 px of room and cards below that. Shown with four leads (one saving, some with no email or message), the builder's line under the table, and a very long name, email and message.",
    sources: ["domain/leads-table.tsx"],
    Demo: LeadsTableDemo,
  },
  {
    id: "lead-inbox-table",
    name: "Lead inbox table",
    description:
      "The admin's Lead inbox (ADR-229): leads typed in, and later leads from Meta and Google ads, wait here until the admin sends them to the project's builder. When the lead came in, name, phone (a call link), project, type, source with the campaign (only admins see them), where it stands, and for a waiting lead Edit, Discard and Send. A table from 1024 px of room and cards below that. Shown waiting (one sending, one with no project yet), sent and discarded.",
    sources: ["domain/lead-inbox-table.tsx"],
    Demo: LeadInboxTableDemo,
  },
  {
    id: "lead-inbox-form",
    name: "Lead inbox form",
    description:
      "The fields of the Add lead and Edit lead drawer (ADR-229): project, type (with the visit date for a site visit), name, phone, email, message (the builder sees it), source and campaign (only admins see them). Empty, a filled site visit with the duplicate warning above it, with errors, and a lead Google sent (its source cannot be changed) while saving.",
    sources: ["domain/lead-inbox-form.tsx"],
    Demo: LeadInboxFormDemo,
  },
  {
    id: "ad-forms-table",
    name: "Ad forms table",
    description:
      "The admin's Ad forms tab (ADR-229 part B): each Meta or Google lead form linked to the project it advertises, so its leads arrive in the Lead inbox with the project chosen. Platform, the admin's name for the form with its form id, project, On or Off, and Edit and Remove. A table from 1024 px of room and cards below that. Shown with a named form, one with no name, and one switched off with a long project.",
    sources: ["domain/ad-forms-table.tsx"],
    Demo: AdFormsTableDemo,
  },
  {
    id: "ad-form-link-form",
    name: "Ad form link form",
    description:
      "The fields of the Link a form and Edit link drawer (ADR-229 part B): platform, form ID, project, an optional name only admins see, and whether the link is on. Empty, a filled Meta form, with errors (the form is already linked, no project), and switched off while saving.",
    sources: ["domain/ad-form-link-form.tsx"],
    Demo: AdFormLinkFormDemo,
  },
  {
    id: "buyer-interest-list",
    name: "Buyer interest",
    description:
      'The admin\'s Buyer interest page (ADR-226): one section for each builder or agent, a card for each customer and home with the points, what earned them, the opt-in, the call back, a direct enquiry, the share and "Shared this week: n of 3". Send to builder opens a note box; a greyed Send says why; Dismiss moves the row to Closed. Shown with a call back on top and its note open, an opted-in customer, a direct enquiry and a share.',
    sources: ["domain/buyer-interest-list.tsx"],
    Demo: BuyerInterestListDemo,
  },
  {
    id: "insights-panel",
    name: "Insights panel",
    description:
      "The numbers of the builder's Dashboard and Insights pages, and of the admin's overview: a choice of dates (7 days, 30 days, This month, Custom, which shows two dates), a choice of project on the full page, and the numbers in groups (Portfolio, Activity, Actions), two to a line on a phone and four or five from 1024 px of room. Charts are not part of it: they come with the chart spike. Shown as the dashboard with a notice above it, as the Insights page, and with a custom range, very large numbers and a long note.",
    sources: ["domain/insights-panel.tsx"],
    Demo: InsightsPanelDemo,
  },
  {
    id: "submissions-table",
    name: "Submissions table",
    description:
      "The forms people filled in, for the admin's Form submissions tab: when, name, mobile (a call link), project, source, form, whether the CRM got it (Delivered with its own id, Failed, Retrying, Not sent) and a Details button. A table from 1024 px of room and cards below that. Shown with five submissions (a dash for what was not given) and a very long name, project and form.",
    sources: ["domain/submissions-table.tsx"],
    Demo: SubmissionsTableDemo,
  },
  {
    id: "submissions-filters",
    name: "Submissions filters",
    description:
      "The boxes above the form submissions: date range (7, 30, 90 days or all time), form, project, source, CRM status and a Reset button. One box to a line on a phone, two on a tablet, all five and Reset on one line on a wide area. Shown with nothing chosen but the last 30 days, and with some chosen.",
    sources: ["domain/submissions-filters.tsx"],
    Demo: SubmissionsFiltersDemo,
  },
  {
    id: "submission-detail",
    name: "Submission details",
    description:
      "Everything one form submission holds, for the drawer that opens from the list: when, name, mobile, email, form, project and source, the answers with the form's own questions, and how the CRM stands, with the reason and the next retry when the delivery failed. Shown as a failed delivery, a delivered one with a very long answer, one with almost nothing in it, and in its drawer.",
    sources: ["domain/submission-detail.tsx"],
    Demo: SubmissionDetailDemo,
  },
  {
    id: "project-form",
    name: "Project form",
    description:
      "The sectioned form where the admin and a builder describe a project: Basics (name, builder for the admin, types, status, price range, BHK options, land area, units, possession, phone), Location (locality, address, a place search box that fills the latitude and longitude, which can still be typed, advantages and nearby places as lists), RERA (a switch that turns the number box on and off), Details (description, specifications, amenities with suggestions) and SEO (page title, slug, meta description), in cards with the section list beside them, the Enquiry form box for the admin only and the save bar. Shown filled for the admin, empty with errors, for a builder (the approval warning, no Builder box, the page address of an approved project locked) and while saving. The media section and the price trends are in the entries below.",
    sources: [
      "domain/project-fields.tsx",
      "domain/project-form-layout.tsx",
      "domain/project-save-bar.tsx",
      "patterns/form-section.tsx",
    ],
    Demo: ProjectFormDemo,
  },
  {
    id: "elevation-box",
    name: "3D building box",
    description:
      "The admin's “3D building” box under a project's form (ADR-237, plan PR 3), only for an apartment, a flat or an office while the 3D view is on: the building description in a text box, Check (the rules' own sentences, or Looks good), a 3D preview opened on request (a still picture here: the Lab draws no extra 3D view), Save, Undo when there is an earlier description and Remove with a question first, and a note that visitors see the change on their next load. Shown checked and good with the preview open, with problems, with no description and no G + N (Save off and the warning to fill in the floors), after a save and while saving. Every word is unapproved.",
    sources: ["domain/elevation-box.tsx"],
    Demo: ElevationBoxDemo,
  },
  {
    id: "project-section-nav",
    name: "Project section list",
    description:
      "The list of the form's sections (Basics, Location, RERA, Details, Media, SEO) with the current one marked and a tick or a warning on a section that is done or needs work, in words for a screen reader too. A row that scrolls sideways on phones and tablets and a column from 1100 px of screen. Shown with nothing done, some done and two needing attention.",
    sources: ["domain/project-section-nav.tsx"],
    Demo: ProjectSectionNavDemo,
  },
  {
    id: "tag-list-field",
    name: "Tag list field",
    description:
      "A list of short phrases typed in one at a time and removed with the x, for amenities, location advantages and nearby places: a box with Add (Enter works too), the count (3 / 30), chips that wrap, and suggestions to tap. Shown empty with suggestions, with a hint and a very long phrase, full, with an error and off while saving.",
    sources: ["patterns/tag-list-field.tsx"],
    Demo: TagListFieldDemo,
  },
  {
    id: "project-media",
    name: "Project media",
    description:
      "The inside of the project form's Media section: four groups of pictures (Project images, Floor plans, Elevations, Plot images, up to 20 each), the Brochure (one PDF) and up to 5 video links, with the count of each group. A new project is not saved yet, so a note says to save first and every box is off. Shown for a new project, a saved one with files in each group, files on their way (uploading, being removed, too large, not a PDF) and while saving.",
    sources: ["domain/project-media.tsx"],
    Demo: ProjectMediaDemo,
  },
  {
    id: "media-group-field",
    name: "Media group field",
    description:
      "One group of files on a form: a grid of tiles with a small picture or a file icon, the name, an x on each and a tile to add more (choose or drop), two to a line on a phone, three from 768 px and four from 1100 px of screen. Shown empty, with pictures and a PDF, as a one-file group (full), with an error on the group and off while saving.",
    sources: ["patterns/media-group-field.tsx"],
    Demo: MediaGroupFieldDemo,
  },
  {
    id: "price-trends-editor",
    name: "Price trends editor",
    description:
      "The admin's box for the monthly price per sq.ft behind the chart on the project page: a month box, a price box and a remove button on each row, Add month and the count (up to 120 months), at the width of the form's side column. Shown empty, with four months, with problems, full and while saving.",
    sources: ["domain/price-trends-editor.tsx"],
    Demo: PriceTrendsEditorDemo,
  },
  {
    id: "places-usage",
    name: "Place search usage",
    description:
      "The admin dashboard card for place search (ADR-131): calls to Ola Maps today and this month, problems in 30 days, a line per day with its Chart / Table switch, where the calls came from and how they ended. With calls, with problems and with no calls yet. Calls only: no cost or balance.",
    sources: ["domain/places-usage-card.tsx"],
    Demo: PlacesUsageDemo,
  },
  {
    id: "place-picker",
    name: "Place picker",
    description:
      "The place search box of the admin and builder forms (ADR-140): search for an area and choose it, and the latitude and longitude boxes fill (they stay editable, and are what is saved). The same three characters, 300 ms pause, and rows as the search box. Shown empty, typing, with results open, picked (a line says the boxes were filled), unavailable (the panel says to type the numbers instead), inside a row of the homepage localities (the approved screen) and inside the project form's Location section (new, for approval).",
    sources: ["domain/place-picker.tsx"],
    Demo: PlacePickerDemo,
  },
];
