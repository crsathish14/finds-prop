import type { Metadata } from "next";
import { Box } from "lucide-react";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { EnquiryCardSkeleton } from "@/components/domain/enquiry-card";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { AskProjectButton, AskProjectFallback } from "@/features/ai-chat";
import { MetaViewContent } from "@/features/analytics";
import { exploreHref, ProjectTurntableSlot } from "@/features/explore";
import { PROJECT_BUCKET, publicStorageUrl } from "@/features/home";
import {
  canonicalProjectPath,
  contactLinks,
  extraRows,
  getProject,
  parseProjectSlug,
  ProjectContactFallback,
  ProjectContactSlot,
  ProjectEnquirySlot,
  ProjectMobileBarFallback,
  ProjectMobileBarSlot,
  projectMetaDescription,
  projectPath,
  projectListOf,
  ProjectScreen,
  projectStructuredData,
  ProjectViewTracker,
} from "@/features/projects";
import { SaveProjectAction } from "@/features/saved";
import { absoluteUrl, breadcrumbList, JsonLd, pageMetadata } from "@/features/seo";
import { InterestTracker } from "@/features/buyer-interest";
import { getFeatureFlags, getSiteSettings, getTranslate, SearchLinks } from "@/features/site";
import { isPrimeProject } from "@/lib/project-prime";
import { publicEnv } from "@/lib/public-env";

/**
 * The price kinds that are what a home costs (or its rent a month), sent to Meta as the event's value (ADR-244); a
 * price per square foot is not.
 */
const META_TOTAL_PRICES = new Set<string | null>(["basic", "all_inclusive", "rent_per_month"]);

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const parsed = parseProjectSlug(slug);
  const translate = await getTranslate();
  if (parsed === null) return { title: translate("projects.page.notFound.title") };
  const result = await getProject(parsed);
  if (result.status === "missing") return { title: translate("projects.page.notFound.title") };
  const { project } = result;
  const cover = project.images[0];
  return pageMetadata({
    title: project.seoTitle?.trim() || project.name,
    description:
      projectMetaDescription(project) ??
      translate("projects.page.metaFallback", {
        name: project.name,
        developer: project.developer.name,
        locality: project.locality,
      }),
    path: projectPath(project.slug),
    siteName: translate("meta.title"),
    image:
      cover === undefined
        ? null
        : publicStorageUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, PROJECT_BUCKET, cover),
    imageAlt: project.name,
  });
}

/**
 * The project page (S4-T09, ADR-046). The address is the project's own slug; the project is read by it.
 * An address that is not a slug, or a slug no approved and published project has, is "not found"; a
 * slug written with capitals is sent (308) to the canonical address. The details are read-only for
 * everyone; the enquiry card behind its own Suspense is the gate for a visitor who is not signed in with
 * a phone and the form for one who is, and the tracker records that the page was opened.
 */
export default async function ProjectPage({ params }: PageProps) {
  const { slug } = await params;
  const parsed = parseProjectSlug(slug);
  if (parsed === null) notFound();
  const result = await getProject(parsed);
  if (result.status === "missing") notFound();
  const { project } = result;

  const canonical = canonicalProjectPath(slug, project.slug);
  if (canonical !== null) permanentRedirect(canonical);

  const translate = await getTranslate();
  const settings = await getSiteSettings();
  const source = (path: string) =>
    publicStorageUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, PROJECT_BUCKET, path);
  const imageSources = project.images.map(source);
  const url = absoluteUrl(projectPath(project.slug));
  // A resale or a project for rent leads back to Resale and rent (ADR-277).
  const list = projectListOf(project);
  const contact = contactLinks(project.contactPhone);
  const brochureSource = project.brochurePath === null ? null : source(project.brochurePath);
  const siteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  // Explore in 3D (ADR-235): a turntable above the photos and a "See in 3D" link, only while the flag is on.
  const explore3d = getFeatureFlags().explore3d;
  const inExplore = exploreHref({
    city: null,
    pick: null,
    builder: project.developer.id,
    project: project.slug,
    floors: false,
  });

  // `pb-24` leaves room under the last section for the phone's bar (hidden from 1024 px).
  return (
    <>
      <main id="main" className="flex-1 pb-24 lg:pb-0">
        <ProjectViewTracker slug={project.slug} />
        <MetaViewContent
          type="project"
          id={project.slug}
          category={project.propertyType ?? "project"}
          price={META_TOTAL_PRICES.has(project.priceType) ? project.price : null}
          city={project.city ?? null}
        />
        {getFeatureFlags().buyerInterest ? (
          <InterestTracker item={{ kind: "project", key: project.slug, action: "page_view" }} />
        ) : null}
        <JsonLd data={projectStructuredData(project, { url, images: imageSources })} />
        <JsonLd
          data={breadcrumbList([
            { name: translate("projects.page.crumb.home"), url: absoluteUrl("/") },
            { name: translate(list.labelKey), url: absoluteUrl(list.path) },
            { name: project.name, url },
          ])}
        />
        <ProjectScreen
          project={project}
          actions={
            <>
              <SaveProjectAction slug={project.slug} />
              {/* The chat gives a guest no project, so a guest signs in first (ADR-171). */}
              <Suspense fallback={<AskProjectFallback slug={project.slug} />}>
                <AskProjectButton slug={project.slug} />
              </Suspense>
              {explore3d ? (
                <Link href={inExplore} variant="nav" className="inline-flex items-center gap-2">
                  <Icon icon={Box} size="sm" />
                  {translate("explore3d.seeIn3d")}
                </Link>
              ) : null}
            </>
          }
          hero={
            explore3d ? (
              <ProjectTurntableSlot
                builderId={project.developer.id}
                slug={project.slug}
                photoSrc={imageSources[0] ?? null}
                photoCount={imageSources.length}
              />
            ) : null
          }
          imageSources={imageSources}
          floorPlanSources={project.floorPlans.map(source)}
          // Call, WhatsApp and Brochure are for a visitor signed in with a phone: a guest's page holds no number and no
          // brochure address, only buttons that open the sign-in. While the check runs, the guest's buttons stand in, so
          // nothing moves when the real links arrive.
          contactActions={
            <Suspense
              fallback={
                <ProjectContactFallback
                  contact={contact}
                  brochureSource={brochureSource}
                  siteKey={siteKey}
                />
              }
            >
              <ProjectContactSlot
                contact={contact}
                brochureSource={brochureSource}
                siteKey={siteKey}
                slug={project.slug}
              />
            </Suspense>
          }
          enquiry={
            <Suspense fallback={<EnquiryCardSkeleton />}>
              <ProjectEnquirySlot
                slug={project.slug}
                developerName={project.developer.name}
                siteKey={siteKey}
              />
            </Suspense>
          }
          extras={extraRows(
            settings.project_fields.fields,
            project.propertyType,
            project.extraFields,
          )}
          mobileEnquiry={
            <Suspense fallback={<ProjectMobileBarFallback contact={contact} siteKey={siteKey} />}>
              <ProjectMobileBarSlot contact={contact} siteKey={siteKey} slug={project.slug} />
            </Suspense>
          }
          prime={isPrimeProject(settings.project_prime, project)}
        />
      </main>
      <SearchLinks page="project" />
    </>
  );
}
