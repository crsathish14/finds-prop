import { InlinePhoneSignIn } from "@/features/auth";
import { builderPath } from "@/features/builder-page";
import { FollowShownCity, getSelectedCity } from "@/features/cities";
import { isSignedOut, LoginWallScreen } from "@/features/login-wall";
import { projectPath, PROJECTS_PATH } from "@/features/projects";
import { getTranslate } from "@/features/site";
import { publicEnv } from "@/lib/public-env";
import { loadExploreFloors } from "./actions";
import { ExploreList } from "./explore-list";
import { getExplorePanel } from "./explore-project-panel";
import { ExploreStage } from "./explore-stage.client";
import { madeUpCity } from "./made-up";
import { cityKeyOf } from "./plan/cities";
import { getExploreBuilder, getExploreCity, getExploreFloors } from "./queries";
import { hrefOf, parseLook, resolveStep, stepFromSearch } from "./state";
import type { ExploreFloor, ExploreProject } from "./types";

type ExploreScreenProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/** "chennai" → "Chennai", for a city whose name no project gives. */
function titleOf(key: string): string {
  return key
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * The /explore page's content (ADR-235). Reads what the address asks for: a signed-in visitor gets the whole city
 * (every live project with a map point, ADR-171's list rule), and a builder's world inside it; a guest gets a
 * builder's world when the address names one (open, like the builder page) and otherwise the made-up city with the
 * sign-in. A project's floors are read here only for an address that opens them; otherwise the scene asks when the
 * project comes into focus. Reads cookies and the address, so it sits under Suspense.
 */
export async function ExploreScreen({ searchParams }: ExploreScreenProps) {
  const search = await searchParams;
  const step = stepFromSearch(search);
  const look = parseLook((name) => search[name]);
  const [signedOut, chosen, translate] = await Promise.all([
    isSignedOut(),
    getSelectedCity(),
    getTranslate(),
  ]);
  const builderProjects = step.builder ? await getExploreBuilder(step.builder) : [];
  const city = step.city ?? cityKeyOf(builderProjects[0]?.city) ?? chosen.key;

  let mode: "city" | "builder" | "guest-city";
  let projects: ExploreProject[];
  if (!signedOut) {
    mode = "city";
    const cityProjects = await getExploreCity(city);
    const known = new Set(cityProjects.map((project) => project.id));
    // A builder named in the address keeps their projects of this city even if the city read missed them.
    projects = [
      ...cityProjects,
      ...builderProjects.filter(
        (project) => !known.has(project.id) && cityKeyOf(project.city) === cityKeyOf(city),
      ),
    ];
  } else if (builderProjects.length > 0) {
    mode = "builder";
    projects = builderProjects;
  } else {
    mode = "guest-city";
    projects = madeUpCity(cityKeyOf(city));
  }

  // The project in focus: its strip and sheet, and its floors (read ahead, so its tower opens at once).
  let initialFloors: { projectId: string; floors: ExploreFloor[] } | null = null;
  const resolved = mode === "guest-city" ? step : resolveStep(step, projects);
  const focus = resolved.project
    ? projects.find((one) => one.slug === resolved.project)
    : undefined;
  const towers =
    focus !== undefined &&
    !["villa", "plot", "vacant_land", "co_working"].includes(focus.propertyType ?? "");
  const [floors, panel] = await Promise.all([
    focus && towers ? getExploreFloors(focus.id) : Promise.resolve(null),
    focus
      ? getExplorePanel(focus.slug, hrefOf({ ...resolved, city }, look))
      : Promise.resolve(null),
  ]);
  if (focus && floors) initialFloors = { projectId: focus.id, floors };

  const cityName =
    projects.find((project) => cityKeyOf(project.city) === cityKeyOf(city))?.city ||
    (chosen.key === city ? chosen.name : titleOf(city));
  const builderName = builderProjects[0]?.builderName;
  const heading =
    mode === "builder" && builderName
      ? translate("explore3d.list.builderHeading", { builder: builderName })
      : translate("explore3d.list.cityHeading", { city: cityName });
  const list = (note?: string) => (
    <ExploreList
      projects={projects}
      heading={heading}
      {...(note ? { note } : {})}
      builderHref={builderPath}
      projectHref={projectPath}
      translate={translate}
    />
  );
  const siteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  return (
    <>
      <ExploreStage
        mode={mode}
        projects={projects}
        cityKey={cityKeyOf(city)}
        city={city}
        cityName={cityName}
        headerCity={chosen.key}
        initialFloors={initialFloors}
        panel={panel}
        loadFloors={loadExploreFloors}
        projectBase={PROJECTS_PATH}
        signIn={mode === "guest-city" ? <InlinePhoneSignIn siteKey={siteKey} /> : null}
        fallback={
          mode === "guest-city" ? (
            <LoginWallScreen kind="projects" siteKey={siteKey} />
          ) : (
            list(translate("explore3d.list.noWebgl"))
          )
        }
        accessibleList={mode === "guest-city" ? null : list()}
      />
      {/* The header's city follows a move to another city here (not in a guest's one-builder world). */}
      {mode === "builder" ? null : <FollowShownCity cityKey={city} />}
    </>
  );
}
