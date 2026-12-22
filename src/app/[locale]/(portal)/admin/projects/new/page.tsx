import type { Metadata } from "next";
import {
  createDraft,
  getBuilderOptions,
  getFormOptions,
  getExtraBoxes,
  ProjectWizard,
  saveDraftStep,
  submitProject,
  updateProject,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getTranslate } from "@/features/site";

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
  return (
    <ProjectWizard
      scope="admin"
      project={null}
      builders={builders}
      forms={forms}
      actions={{
        create: createDraft,
        saveStep: saveDraftStep,
        submit: submitProject,
        update: updateProject,
      }}
      extraBoxes={await getExtraBoxes()}
      listHref="/admin/projects"
      editBase="/admin/projects"
      placePicker={AdminPlacePicker}
    />
  );
}
