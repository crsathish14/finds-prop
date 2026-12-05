import { ProjectTurntable } from "./project-turntable.client";
import { getExploreProject } from "./queries";
import { hrefOf } from "./state";

type ProjectTurntableSlotProps = {
  builderId: string;
  slug: string;
  /** The project's first photo, shown where the 3D view cannot be drawn. */
  photoSrc: string | null;
  photoCount: number;
};

/**
 * The project page's 3D turntable (ADR-235, plan step 5): reads the project in the scene's shape (the builder's
 * cached world) and draws the turntable, with "See in 3D" opening /explore at the project. Nothing when the project
 * is not in the builder's live world (no map point), so the page shows its gallery as before.
 */
export async function ProjectTurntableSlot({
  builderId,
  slug,
  photoSrc,
  photoCount,
}: ProjectTurntableSlotProps) {
  const project = await getExploreProject(builderId, slug);
  if (project === null) return null;
  return (
    <ProjectTurntable
      project={project}
      exploreHref={hrefOf({
        city: null,
        pick: null,
        builder: builderId,
        project: slug,
        floors: false,
      })}
      photoSrc={photoSrc}
      photoCount={photoCount}
    />
  );
}
