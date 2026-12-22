import type { Metadata } from "next";
import {
  createMyDraft,
  getExtraBoxes,
  ProjectWizard,
  saveMyDraftStep,
  submitMyProject,
  updateMyProject,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getTranslate } from "@/features/site";

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("builderPortal.projects.metaTitleNew") };
}

/**
 * The builder's new project page (builder posting plan, PR 5): the first steps of the stepped flow. What is typed on
 * the first two steps is held in the browser; Continue on the second makes a draft and opens its own address, where
 * the rest of the steps are. Nothing is sent for approval until the builder presses Send on the last step.
 */
export default async function NewBuilderProjectPage() {
  return (
    <ProjectWizard
      project={null}
      actions={{
        create: createMyDraft,
        saveStep: saveMyDraftStep,
        submit: submitMyProject,
        update: updateMyProject,
      }}
      listHref="/builder/projects"
      editBase="/builder/projects"
      placePicker={AdminPlacePicker}
      extraBoxes={await getExtraBoxes()}
    />
  );
}
