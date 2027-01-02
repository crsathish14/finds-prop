import "server-only";
import type { SearchParams } from "@/features/search";
import type { ProjectPrimeRules } from "@/lib/project-prime";
import { getProjectKinds, getProjects } from "./queries";
import { resaleProjects, type RankedProject } from "./resale-list";

/**
 * The resales and projects for rent a search on Resale and rent lists (ADR-277): live projects of active builders, of
 * the address's city or of every city, as the homes are. A failed read lists none, and the homes still answer.
 */
export async function getResaleProjects(
  params: SearchParams,
  options: { primeRules: ProjectPrimeRules; radiusKm: number },
): Promise<RankedProject[]> {
  const list = await getProjects(params.city, "resale_rent");
  if (list.status === "failed" || list.projects.length === 0) return [];
  const extras = await getProjectKinds(list.projects.map((project) => project.slug));
  return resaleProjects(list.projects, params, { ...options, extras });
}
