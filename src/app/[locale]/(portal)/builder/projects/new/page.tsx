import type { Metadata } from "next";
import {
  chatMyProject,
  createMyDraft,
  deleteMyAiReports,
  FILL_PDF_MAX_BYTES,
  FILL_PDF_MAX_PAGES,
  FILL_PER_DAY,
  FILL_TEXT_MAX,
  FILL_TEXT_MIN,
  fillMyProjectFromPdf,
  fillMyProjectFromText,
  getExtraBoxes,
  ProjectStart,
  ProjectWizard,
  readAiUploadFolder,
  reportMyAiProblem,
  saveMyDraftStep,
  submitMyProject,
  updateMyProject,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getFeatureFlags, getTranslate } from "@/features/site";

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("builderPortal.projects.metaTitleNew") };
}

/**
 * The builder's new project page (builder posting plan, PR 5): the first steps of the stepped flow. What is typed on
 * the first two steps is held in the browser; Continue on the second makes a draft and opens its own address, where
 * the rest of the steps are. With the AI flag on, a start screen comes first (fill by hand, paste text, upload a brochure or chat). Nothing is sent for approval until the builder presses Send on the last step.
 */
export default async function NewBuilderProjectPage() {
  const wizard = {
    project: null,
    actions: {
      create: createMyDraft,
      saveStep: saveMyDraftStep,
      submit: submitMyProject,
      update: updateMyProject,
    },
    listHref: "/builder/projects",
    editBase: "/builder/projects",
    placePicker: AdminPlacePicker,
    extraBoxes: await getExtraBoxes(),
  };
  // With FLAG_BUILDER_AI off the wizard opens at once, as before (ADR-257).
  if (!getFeatureFlags().builderAi) return <ProjectWizard {...wizard} />;
  return (
    <ProjectStart
      wizard={wizard}
      fill={fillMyProjectFromText}
      fillPdf={fillMyProjectFromPdf}
      uploadFolder={await readAiUploadFolder()}
      pdfMaxBytes={FILL_PDF_MAX_BYTES}
      pdfMaxPages={FILL_PDF_MAX_PAGES}
      textMin={FILL_TEXT_MIN}
      textMax={FILL_TEXT_MAX}
      perDay={FILL_PER_DAY}
      chat={{ turn: chatMyProject, report: reportMyAiProblem, deleteReports: deleteMyAiReports }}
    />
  );
}
