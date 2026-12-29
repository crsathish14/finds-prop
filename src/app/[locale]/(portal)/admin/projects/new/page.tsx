import type { Metadata } from "next";
import {
  chatProject,
  createDraft,
  FILL_PDF_MAX_BYTES,
  FILL_PDF_MAX_PAGES,
  FILL_PER_DAY,
  FILL_TEXT_MAX,
  FILL_TEXT_MIN,
  fillProjectFromPdf,
  fillProjectFromText,
  getBuilderOptions,
  getFormOptions,
  getExtraBoxes,
  ProjectStart,
  ProjectWizard,
  readAiUploadFolder,
  reportAiProblem,
  saveDraftStep,
  submitProject,
  updateProject,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getFeatureFlags, getTranslate } from "@/features/site";

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.projectForm.metaTitleNew") };
}

/**
 * The admin's new project page (S7-T02, FR-ADM-04; ADR-256): the project's steps, for the builder the admin names on
 * the first screen. The builders and the forms to choose from are read as the signed-in admin; the role gate in the
 * layout has already sent anyone else away. The draft is made when the place step is continued, and its page is opened
 * on the next step.
 */
export default async function NewProjectPage() {
  const [builders, forms] = await Promise.all([getBuilderOptions(), getFormOptions()]);
  const wizard = {
    scope: "admin" as const,
    project: null,
    builders,
    forms,
    actions: {
      create: createDraft,
      saveStep: saveDraftStep,
      submit: submitProject,
      update: updateProject,
    },
    extraBoxes: await getExtraBoxes(),
    listHref: "/admin/projects",
    editBase: "/admin/projects",
    placePicker: AdminPlacePicker,
  };
  // With FLAG_BUILDER_AI off the wizard opens at once, as before (ADR-257).
  if (!getFeatureFlags().builderAi) return <ProjectWizard {...wizard} />;
  return (
    <ProjectStart
      wizard={wizard}
      fill={fillProjectFromText}
      fillPdf={fillProjectFromPdf}
      uploadFolder={await readAiUploadFolder()}
      pdfMaxBytes={FILL_PDF_MAX_BYTES}
      pdfMaxPages={FILL_PDF_MAX_PAGES}
      textMin={FILL_TEXT_MIN}
      textMax={FILL_TEXT_MAX}
      perDay={FILL_PER_DAY}
      chat={{ turn: chatProject, report: reportAiProblem }}
    />
  );
}
