export {
  canonicalProjectPath,
  isProjectSlug,
  parseProjectSlug,
  PROJECTS_PATH,
  projectPath,
} from "./address";
export { toProjectCard } from "./cards";
export {
  getProject,
  getProjectKinds,
  getProjects,
  getProjectsForGuest,
  parseProjectListItems,
  PROJECT_LIST_LIMIT,
  PROJECTS_TAG,
  type ProjectKind,
  type ProjectList,
  type ProjectResult,
} from "./queries";
export { submitProjectLead } from "./actions";
export { createLeadMailFinder } from "./service";
export { RENT_PROJECTS_MAX } from "./rent-projects";
export { getRentProjects } from "./rent-projects.server";
export { indiaToday, visitDateProblem, visitDateWindow } from "./lead-view";
export { OFFER_TYPES, PRICE_TYPES, PROJECT_STATUSES } from "./schemas";
export type {
  OfferType,
  PriceType,
  ProjectData,
  ProjectListItem,
  ProjectStatus,
  ProjectUnit,
  TrendPoint,
  UnitStatus,
} from "./types";
export {
  bhkSizes,
  contactLinks,
  developerInitials,
  areaRange,
  orderUnits,
  extraRows,
  priceOf,
  projectMetaDescription,
  reraReason,
  reraTag,
  specificationRows,
  specItems,
  trendSeries,
  TREND_MONTHS,
  UNITS_SHOWN,
  unitsSummary,
  videoLinks,
  type SpecItem,
} from "./view";
export { ProjectsRetry } from "./projects-retry.client";
export { ProjectsScreen } from "./projects-screen";
export { ProjectsSkeleton } from "./projects-skeleton";
export { ProjectEnquirySlot } from "./enquiry-slot";
export { ProjectContactSlot, ProjectMobileBarSlot } from "./contact-slot";
export { ProjectContactGate, ProjectMobileBarGate } from "./project-contact-gate.client";
export { ProjectLeadCard } from "./project-lead-card.client";
export { ProjectViewTracker } from "./project-view-tracker.client";
export { ProjectMobileBar, ProjectMobileEnquire } from "./project-mobile-bar";
export { ProjectNotFound } from "./project-not-found";
export { ProjectScreen } from "./project-screen";
export { ProjectSkeleton } from "./project-skeleton";
export { projectStructuredData } from "./structured-data";
