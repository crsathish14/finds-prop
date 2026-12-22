import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  createMyDraft,
  getExtraBoxes,
  getProjectForEdit,
  ProjectWizard,
  projectIdSchema,
  saveMyDraftStep,
  submitMyProject,
  updateMyProject,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getTranslate } from "@/features/site";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string | string[] }>;
};

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("builderPortal.projects.metaTitleEdit") };
}

/**
 * The builder's own project in steps (builder posting plan, PR 5): a draft to carry on, or a project that was sent to
 * change. The step is in the address (`?step=price`), so Back, refresh and a link all work; one that is not a step
 * is ignored and a draft opens where something is still missing. An address that is not a project id, or a project
 * that is not the builder's own, is "not found" (`my_projects()` returns only their own, so another builder's project
 * looks the same as one that does not exist). Read as the signed-in builder, never cached; the role gate in the layout
 * has already sent anyone else away.
 */
export default async function EditBuilderProjectPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { step } = await searchParams;
  const parsed = projectIdSchema.safeParse({ projectId: id });
  if (!parsed.success) notFound();
  const project = await getProjectForEdit("builder", parsed.data.projectId);
  if (!project) notFound();
  return (
    <ProjectWizard
      project={project}
      requestedStep={typeof step === "string" ? step : undefined}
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
