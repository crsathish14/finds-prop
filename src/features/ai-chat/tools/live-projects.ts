import "server-only";
import { getProjects, getProjectsForGuest } from "@/features/projects";
import type { ToolContext } from "./types";

/**
 * The live projects for this customer: a signed-in customer's own read, or the server-only read for a guest (owner,
 * 29 Nov 2026: guests see projects in the chat too; changes ADR-200 for the chat only). A project's own details
 * (`get_project`) and the projects page still need sign-in.
 */
export function liveProjects(cityKey: string | null, context: ToolContext) {
  if (context.signedIn) return cityKey === null ? getProjects() : getProjects(cityKey);
  return cityKey === null ? getProjectsForGuest() : getProjectsForGuest(cityKey);
}
