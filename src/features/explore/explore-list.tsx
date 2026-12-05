import { Heading } from "@/components/ui/heading";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import type { ExploreProject } from "./types";

type Translate = (key: string, values?: Record<string, string | number>) => string;

type ExploreListProps = {
  projects: readonly ExploreProject[];
  /** The heading: the city's builders, or one builder's projects. */
  heading: string;
  /** A line above the list (shown when the list stands in for the scene). */
  note?: string;
  builderHref: (builderId: string) => string;
  projectHref: (slug: string) => string;
  translate: Translate;
};

const STATUS_KEY = {
  new_launch: "domain.projectCard.status.newLaunch",
  under_construction: "domain.projectCard.status.underConstruction",
  ready_to_move: "domain.projectCard.status.readyToMove",
} as const;

/**
 * The builders and projects of the 3D view as a plain list (ADR-235): what a device that cannot draw 3D sees at the
 * same address, and, hidden from sight, what a screen reader or the keyboard reaches while the scene is drawn. Every
 * builder links to their page and every project to its page. `translate` is the page's, over the whole message file.
 */
export function ExploreList({
  projects,
  heading,
  note,
  builderHref,
  projectHref,
  translate,
}: ExploreListProps) {
  const byBuilder = new Map<string, ExploreProject[]>();
  for (const project of projects) {
    const list = byBuilder.get(project.builderId) ?? [];
    list.push(project);
    byBuilder.set(project.builderId, list);
  }
  const builders = [...byBuilder.values()].sort((first, second) =>
    (first[0]?.builderName ?? "").localeCompare(second[0]?.builderName ?? ""),
  );
  return (
    <section aria-labelledby="explore-list-title" className="flex flex-col gap-6 p-4">
      <Heading as="h2" size="3" id="explore-list-title">
        {heading}
      </Heading>
      {note ? <Text tone="muted">{note}</Text> : null}
      {builders.length === 0 ? <Text tone="muted">{translate("explore3d.empty")}</Text> : null}
      {builders.map((own) => {
        const first = own[0];
        if (!first) return null;
        return (
          <div key={first.builderId} className="flex flex-col gap-2">
            <Heading as="h3" size="3">
              <Link href={builderHref(first.builderId)}>
                {translate("explore3d.list.builderPage", { builder: first.builderName })}
              </Link>
            </Heading>
            <ul className="flex flex-col gap-1">
              {own.map((project) => (
                <li key={project.id}>
                  <Link href={projectHref(project.slug)}>{project.name}</Link>
                  <Text as="span" variant="small" tone="muted">
                    {" "}
                    {translate("explore3d.list.projectMeta", {
                      locality: project.locality,
                      status: project.status ? translate(STATUS_KEY[project.status]) : "",
                    })}
                  </Text>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
