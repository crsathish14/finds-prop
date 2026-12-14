import "server-only";
import { PROPERTY_TYPES, type PropertyType } from "@/config/search-options";
import { getProject } from "@/features/projects";
import { getProperty } from "@/features/property";
import { savedRefs } from "@/features/saved";
import { projectIsKind } from "../tools/property-kinds";
import type { LearnReads } from "./learn";

/**
 * The real reads the memory learns likes from (ADR-249): the customer's own saved list (their session, the saved
 * feature's own read) and the kind of a home or project from its public page's cached read.
 */
async function kindsOf(key: string): Promise<readonly PropertyType[]> {
  const split = key.indexOf(":");
  const kind = key.slice(0, split);
  const id = key.slice(split + 1);
  if (kind === "home") {
    const result = await getProperty(id);
    if (result.status !== "found") return [];
    const type = PROPERTY_TYPES.find((known) => known === result.property.propertyType);
    return type === undefined ? [] : [type];
  }
  if (kind === "project") {
    const result = await getProject(id);
    if (result.status !== "found") return [];
    // The page read gives the builder's word for the kind; a project of unknown type counts as residential.
    const project = { projectType: null, propertyType: result.project.propertyType };
    return PROPERTY_TYPES.filter((known) => projectIsKind(project, known));
  }
  return [];
}

export const REAL_LEARN_READS: LearnReads = {
  savedKeys: async () => (await savedRefs()).map((ref) => `${ref.kind}:${ref.key}`),
  kindsOf,
};
