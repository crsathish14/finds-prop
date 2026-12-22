import type { LabEntry } from "../types";
import {
  ProjectEditingBannerDemo,
  ProjectStepAdminDemo,
  ReraFollowUpAlertsDemo,
} from "./builder-admin-demos";

/**
 * What the admin adds to the builder's project flow (builder posting plan, PR 4, ADR-253, ADR-254): the banner "You are
 * editing for {builder}", the Admin step, and the two RERA follow-up lists above the Projects table. Words come from
 * `builderPortal.postProject` and `admin.projects.rera` in en.json.
 */
export const BUILDER_ADMIN: LabEntry[] = [
  {
    id: "project-editing-banner",
    name: "Editing banner",
    description:
      "'You are editing for {builder}', at the top of the flow when an admin works on a builder's project. A normal name, a very long name that wraps, and the sentence alone.",
    sources: ["domain/project-editing-banner.tsx"],
    Demo: ProjectEditingBannerDemo,
  },
  {
    id: "project-step-admin",
    name: "Admin step",
    description:
      "The one step only an admin sees: the builder, the enquiry form, the page title, page address and meta description, and the price trends. With the banner above, a new project (the builder is chosen here), an approved project (the page address is locked), the builder missing, and saving.",
    sources: ["domain/project-step-admin.tsx", "domain/price-trends-editor.tsx"],
    Demo: ProjectStepAdminDemo,
  },
  {
    id: "rera-follow-up-alerts",
    name: "RERA follow-up lists",
    description:
      "The admin's two lists above the Projects table (ADR-253): numbers a builder added to a live project (Mark as checked, or Send back to Pending) and projects whose number is still awaited. Both lists, only the first with an answer being sent, and only the second.",
    sources: ["domain/rera-follow-up-alerts.tsx"],
    Demo: ReraFollowUpAlertsDemo,
  },
];
