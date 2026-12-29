import type { LabEntry } from "../types";
import {
  ProjectDraftsCardDemo,
  ProjectStepMediaDemo,
  ProjectStepPlaceDemo,
  ProjectStepPriceDemo,
  ProjectStepReviewDemo,
  ProjectStepStatusDemo,
  ProjectStepTypeDemo,
} from "./builder-demos";

/**
 * The steps of the builder's project flow and its Drafts card (builder posting plan, PR 4, ADR-254): the wizard's frame
 * and footer are the seller's own (Seller board); here are the six steps a builder fills in and the card that lets
 * them continue a draft. Words come from `builderPortal.postProject` in en.json and are for the owner to approve.
 */
export const BUILDER: LabEntry[] = [
  {
    id: "project-step-type",
    name: "Step 1: What you are building",
    description:
      "The kind of project, the property type, sale or rent, and the plot or villa kind, asked as cards. Nothing chosen, an apartment (choose Plot and it asks before it removes the BHK options), a plot, a commercial office, the missing answers marked, and saving.",
    sources: [
      "domain/project-step-frame.tsx",
      "domain/project-step-type.tsx",
      "domain/wizard-shell.tsx",
      "domain/wizard-footer.tsx",
      "domain/choice-cards.tsx",
      "patterns/confirm-dialog.tsx",
    ],
    Demo: ProjectStepTypeDemo,
  },
  {
    id: "project-step-place",
    name: "Step 2: Where it is",
    description:
      "The name, city and locality, the address with the place search, and the two lists. A new project (the draft is made on Continue), filled in, the three required boxes missing, the draft limit reached, without the place search, and saving.",
    sources: ["domain/project-step-place.tsx", "domain/place-picker.tsx"],
    Demo: ProjectStepPlaceDemo,
  },
  {
    id: "project-step-price",
    name: "Step 3: Price and size",
    description:
      "One price with the line 'Buyers will see', the price type in short words with its long explanation under it, and the size boxes that fit: BHK, the area range, towers and floors, land, and rent amounts. An apartment, no price yet, a plot, an office for rent, problems, and saving.",
    sources: ["domain/project-step-price.tsx"],
    Demo: ProjectStepPriceDemo,
  },
  {
    id: "project-step-status",
    name: "Step 4: Status and RERA",
    description:
      "Where the work stands and the RERA registration with its three states. Registered (the number), applied (the day, and a note that the number can come later), not applicable (the reason), ready to move, a live project waiting for its number, problems, a number in the wrong shape, and saving.",
    sources: ["domain/project-step-status.tsx"],
    Demo: ProjectStepStatusDemo,
  },
  {
    id: "project-step-media",
    name: "Step 5: Photos and details",
    description:
      "The pictures, floor plans and brochure (nothing is locked, the draft exists), then the phone, description, specifications and amenities. With pictures, with nothing added (photos are optional), and saving.",
    sources: ["domain/project-step-media.tsx", "domain/project-media.tsx"],
    Demo: ProjectStepMediaDemo,
  },
  {
    id: "project-step-review",
    name: "Step 6: Review and send",
    description:
      "The summary with Edit on each row, the list of boxes to fix with a Fix this button for each, the one approval note, and the one copper button. Ready, two problems, sending failed, sending, and a very long name.",
    sources: ["domain/project-step-review.tsx", "domain/review-list.tsx", "domain/next-steps.tsx"],
    Demo: ProjectStepReviewDemo,
  },
  {
    id: "project-drafts-card",
    name: "Drafts card",
    description:
      "'Continue where you stopped' on the Projects page: each draft with when it was saved, the days left before it is removed, Continue and Delete draft. Two drafts (one with few days left), a draft being deleted, and the limit reached.",
    sources: ["domain/project-drafts-card.tsx", "domain/drafts-list.tsx"],
    Demo: ProjectDraftsCardDemo,
  },
];
