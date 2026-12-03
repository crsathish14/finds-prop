/**
 * The address of a builder's own page: `/builders/{id}` (ADR-231). It lives here, in the lowest layer, because the cards of
 * the home page, the projects and the project page all link to it and must not import one another. The id is the builder's
 * (a builders row); an agent's id sent here goes on to the agent's page.
 */
export const BUILDERS_PATH = "/builders";

export function builderPath(id: string): string {
  return `${BUILDERS_PATH}/${id}`;
}
