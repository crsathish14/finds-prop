import type { LabEntry } from "../types";
import { JobClosePostingDemo, JobFormDemo, JobManagerDemo } from "./admin-careers-demos";
import {
  CareersItemsFieldDemo,
  CareersPictureFieldDemo,
  SiteCareersPageDemo,
} from "./admin-careers-page-demos";
import { CareersBannerDemo, CareersSectionsDemo, JobRowWideDemo } from "./careers-page-demos";
import { JobApplyDemo, JobCardDemo, JobDetailDemo, JobFiltersDemo } from "./careers-demos";

/**
 * What Careers is drawn with (ADR-143 phase 4): on the public side the job card, the search and filters with the empty
 * and loading states, the job page's header and body, and the Apply button; on the admin side the list of jobs, the
 * job form and the Close posting button with its question. It has its own board because the Site content board had
 * grown too tall to photograph in one go. It mirrors the admin Site content screen, the nearest approved design, until
 * the owner approves a Careers design.
 */
export const CAREERS: LabEntry[] = [
  {
    id: "careers-banner",
    name: "Careers banner",
    description:
      "The top of the public Careers page (WEB-BL-022): a small line, the headline with the admin's chosen words in copper, a sentence, the one button that scrolls to the open jobs, the place of the open jobs (worked out from the jobs, so nobody keeps it up to date) and a picture or the teal arch panel. Every word is the admin's, so a box left empty is not drawn. Shown with every part, with a picture, with only the headline (also what the page looks like with no open job: no button, no place) and with very long words.",
    sources: ["domain/careers-banner.tsx"],
    Demo: CareersBannerDemo,
  },
  {
    id: "job-row-wide",
    name: "Wide job row",
    description:
      "One open job across the full width, used while three or fewer jobs are open (WEB-BL-022): the department, the title, the place, work mode and type, the experience and pay, the one View job and apply button, and the first three duties of the job from its own form. A job with no experience, pay or closing date shows no empty line. Shown with every fact, with only the required facts, with no duties, with very long words and loading.",
    sources: ["domain/job-row-wide.tsx"],
    Demo: JobRowWideDemo,
  },
  {
    id: "careers-sections",
    name: "How we work and How to apply",
    description:
      "The two text sections of the Careers page (WEB-BL-022): How we work, a heading and up to six points, and How to apply, up to five numbered steps. All words are the admin's; a point or step can have a title, a text or both, and a section with no heading or no items is not drawn. Shown with four points, with no heading, with three steps and with five steps and a very long word.",
    sources: ["domain/careers-points.tsx", "domain/careers-steps.tsx", "domain/section-head.tsx"],
    Demo: CareersSectionsDemo,
  },
  {
    id: "site-careers-page",
    name: "Careers page content",
    description:
      "The admin's page for every sentence and the picture of the public Careers page (WEB-BL-022, ADR-273), opened from the Page content button of the Careers list: the Site content frame without its tab bar and with a way back, a live preview, and five cards of boxes: the Banner (small line, headline, the words to colour with a note when they are not in the headline, text, button words, picture), How we work (show or hide, heading, up to six points), Open jobs (heading), How to apply (show or hide, heading, up to five steps) and the Search result (title, description). An empty box is left out of the page. Shown as it opens with the starting words, and with problems marked on the boxes.",
    sources: [
      "domain/site-careers-fields.tsx",
      "domain/site-careers-preview.tsx",
      "domain/site-content-layout.tsx",
      "domain/project-save-bar.tsx",
    ],
    Demo: SiteCareersPageDemo,
  },
  {
    id: "careers-items-field",
    name: "Careers points and steps list",
    description:
      "The list of points (up to six) and steps (up to five) of the Careers page content (WEB-BL-022): a title and a sentence on each row, added at the end, removed, and reordered with the grip or the Move up and Move down buttons. A row with both boxes empty is left out of the page. Shown with four points, empty, and full with a problem marked on a row and a very long word.",
    sources: ["domain/careers-items-field.tsx", "patterns/sortable-list.tsx"],
    Demo: CareersItemsFieldDemo,
  },
  {
    id: "careers-picture-field",
    name: "Careers banner picture box",
    description:
      "The banner picture of the Careers page content (WEB-BL-022): the picture, Choose a picture, Replace picture and Remove picture, and the box that says what the picture shows, needed whenever there is a picture. A picture over 480 KB is offered a lower quality first. Shown with no picture (the teal arch panel is used), with a picture, uploading, and with a problem on the picture and on its description.",
    sources: ["domain/careers-picture-field.tsx", "patterns/form-field.tsx"],
    Demo: CareersPictureFieldDemo,
  },
  {
    id: "job-card",
    name: "Job card",
    description:
      "One open job in the Careers list and in search results (ADR-143): the department, work mode and type as badges, the title as the card's one link, the place and the experience, a short summary and when applications close. Missing facts are left out. A search result shows a passage around the matched words with the matches marked. Shown with every fact, as a search result, with only the required facts, with a very long title, department, place and word, and loading.",
    sources: ["domain/job-card.tsx"],
    Demo: JobCardDemo,
  },
  {
    id: "job-filters",
    name: "Job filters",
    description:
      "What narrows the Careers list (ADR-143 section 4), all kept in the address so a filtered list can be linked: the search box (a search landmark with a hidden label and a Search button), and a Department, Location, Work mode and Job type choice, with the count of open jobs or of matches and a way to clear everything. It is one form, so it works without scripts. Shown with nothing chosen, with words and two filters chosen, with no match (the empty state under the bar) and with no open job at all.",
    sources: ["domain/job-filters.tsx", "ui/select.tsx", "patterns/empty-state.tsx"],
    Demo: JobFiltersDemo,
  },
  {
    id: "job-detail",
    name: "Job detail sections",
    description:
      "The parts of a job page (ADR-143): the header (department and badges, the page's only level-1 title, the summary and the facts: place, experience, pay, posted and closing dates), and the body (the description in paragraphs, the responsibilities and the requirements as lists, all plain text so typed markup shows as typed). Shown with every fact, with only the required facts and no responsibilities, and with a very long title and unbroken words.",
    sources: ["domain/job-detail-sections.tsx"],
    Demo: JobDetailDemo,
  },
  {
    id: "job-apply",
    name: "Job apply button",
    description:
      "How a visitor applies (ADR-143, decision D4): the platform stores no applications, so the button is a link to the employer's own page, opened in a new tab, or an email with the subject filled in, with a line saying what will happen. When the job has closed it gives way to a note and a link back to the open jobs. It is the one copper button of the page. Shown for a link, for an email and for a closed job.",
    sources: ["domain/job-apply-button.tsx"],
    Demo: JobApplyDemo,
  },
  {
    id: "job-manager",
    name: "Job admin list",
    description:
      "The admin's list of jobs (ADR-143 section 5): the heading with Add job and Departments, tabs for All, Open, Drafts, Closed and Trash with counts, a department filter and a search, a table that becomes cards below 1024 px of room, and on each row its status as a word (an open job past its closing date says Expired), Edit, Open, Close posting or Reopen, and Move to Trash (Restore in the Trash). Shown as a try-it list, the Trash tab, a list being changed, nothing yet and no match.",
    sources: [
      "domain/job-manager.tsx",
      "patterns/responsive-table.tsx",
      "patterns/form-field.tsx",
      "ui/chip.tsx",
    ],
    Demo: JobManagerDemo,
  },
  {
    id: "job-form",
    name: "Job form",
    description:
      "The boxes of the Careers editor (ADR-143 section 5), in four sections: Basics (title, address with a warning when the job is open, department, place, experience, work mode and type), About the job (summary, description, responsibilities and requirements, with counters), How to apply (a link or an email, never both, and an optional pay note) and the Closing date. They sit above the project form's save bar. Shown empty (try it), an open job being edited, with problems on the boxes, saving and with no department yet.",
    sources: [
      "domain/job-form-fields.tsx",
      "patterns/form-section.tsx",
      "ui/segmented-control.tsx",
      "domain/project-save-bar.tsx",
    ],
    Demo: JobFormDemo,
  },
  {
    id: "job-close-posting",
    name: "Close posting",
    description:
      "The Close posting button of the job editor and the question it asks first (ADR-143 section 5). Closing takes the job off the site at once; it stays in the list as Closed and can be opened again. The question puts focus on Keep it open, so Enter never closes a posting by accident. Shown as a try-it button (the confirm works for a moment) and off, with its reason, when the job is not open.",
    sources: ["domain/job-close-posting.tsx", "patterns/confirm-dialog.tsx"],
    Demo: JobClosePostingDemo,
  },
];
