import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ELEVATION_KINDS, getProjectElevation, ProjectElevationBox } from "@/features/explore";
import {
  getBuilderOptions,
  getFormOptions,
  getProjectForEdit,
  getExtraBoxes,
  ProjectForm,
  projectIdSchema,
  updateProject,
} from "@/features/project-editor";
import { AdminPlacePicker } from "@/features/search";
import { getFeatureFlags, getTranslate } from "@/features/site";

type PageProps = { params: Promise<{ id: string }> };

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.projectForm.metaTitleEdit") };
}

/**
 * The admin's edit project page (S7-T02, FR-ADM-04): the same form, filled with what is stored, with the media section
 * and the price trends open. An address that is not a project id, or a project that does not exist, is "not found". The
 * project, the builders and the forms are read as the signed-in admin (never cached, so the form opens with what is
 * stored); the role gate in the layout has already sent anyone else away.
 *
 * Under the form, the "3D building" box (ADR-237, plan PR 3): only while FLAG_EXPLORE_3D is on, and only for an
 * apartment, a flat or an office. It is its own block with its own buttons, outside the project form, so the form's
 * Save never sends it. The builder's edit page does not have it.
 */
export default async function EditProjectPage({ params }: PageProps) {
  const { id } = await params;
  const parsed = projectIdSchema.safeParse({ projectId: id });
  if (!parsed.success) notFound();
  const explore3d = getFeatureFlags().explore3d;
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
      <ProjectForm
        extraBoxes={await getExtraBoxes()}
        scope="admin"
        project={project}
        builders={builders}
        forms={forms}
        save={updateProject}
        backHref="/admin/projects"
        editBase="/admin/projects"
        placePicker={AdminPlacePicker}
      />
      {showBuilding ? <ProjectElevationBox initial={elevation} /> : null}
    </div>
  );
}
