import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ELEVATION_KINDS, getProjectElevation, ProjectElevationBox } from "@/features/explore";
import {
  getBuilderOptions,
  getFormOptions,
  getProjectForEdit,
  getExtraBoxes,
  ProjectWizard,
  projectIdSchema,
  saveDraftAdmin,
  saveDraftStep,
  submitProject,
  updateProject,
  createDraft,
  FILL_PDF_MAX_BYTES,
  FILL_PDF_MAX_PAGES,
  FILL_PER_DAY,
  FILL_TEXT_MAX,
  FILL_TEXT_MIN,
  fillProjectFromPdf,
  fillProjectFromText,
  readAiUploadFolder,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getFeatureFlags, getTranslate } from "@/features/site";

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ step?: string | string[] }>;
};

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.projectForm.metaTitleEdit") };
}

/**
 * The admin's edit project page (S7-T02, FR-ADM-04; ADR-256): the same steps as the builder's, filled with what is
 * stored, with the Admin step (builder, enquiry form, page title and address, price trends) before the review. The step
 * is in the address. An address that is not a project id, or a project that does not exist, is "not found". The
 * project, the builders and the forms are read as the signed-in admin (never cached, so the form opens with what is
 * stored); the role gate in the layout has already sent anyone else away.
 *
 * Under the form, the "3D building" box (ADR-237, plan PR 3): only while FLAG_EXPLORE_3D is on, and only for an
 * apartment, a flat or an office. It is its own block with its own buttons, outside the steps, so their buttons never
 * send it. The builder's edit page does not have it.
 */
export default async function EditProjectPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const { step } = await searchParams;
  const parsed = projectIdSchema.safeParse({ projectId: id });
  if (!parsed.success) notFound();
  const explore3d = getFeatureFlags().explore3d;
  const aiOn = getFeatureFlags().builderAi;
  const [project, builders, forms, elevation] = await Promise.all([
    getProjectForEdit("admin", parsed.data.projectId),
    getBuilderOptions(),
    getFormOptions(),
    explore3d ? getProjectElevation(parsed.data.projectId) : Promise.resolve(null),
  ]);
  if (!project) notFound();
  const showBuilding =
    elevation !== null &&
    elevation.propertyType !== null &&
    ELEVATION_KINDS.includes(elevation.propertyType);
  return (
    <div className="flex flex-col gap-6 pb-6">
      <ProjectWizard
        scope="admin"
        project={project}
        {...(typeof step === "string" ? { requestedStep: step } : {})}
        builders={builders}
        forms={forms}
        actions={{
          create: createDraft,
          saveStep: saveDraftStep,
          saveAdmin: saveDraftAdmin,
          submit: submitProject,
          update: updateProject,
        }}
        extraBoxes={await getExtraBoxes()}
        listHref="/admin/projects"
        editBase="/admin/projects"
        placePicker={AdminPlacePicker}
        // With FLAG_BUILDER_AI off the draft's first step is exactly as before (ADR-257).
        {...(aiOn
          ? {
              aiFill: {
                fill: fillProjectFromText,
                fillPdf: fillProjectFromPdf,
                uploadFolder: await readAiUploadFolder(),
                pdfMaxBytes: FILL_PDF_MAX_BYTES,
                pdfMaxPages: FILL_PDF_MAX_PAGES,
                textMin: FILL_TEXT_MIN,
                textMax: FILL_TEXT_MAX,
                perDay: FILL_PER_DAY,
              },
            }
          : {})}
      />
      {showBuilding ? <ProjectElevationBox initial={elevation} /> : null}
    </div>
  );
}
