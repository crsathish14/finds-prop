import { getLocale } from "next-intl/server";
import { Suspense, type ReactNode } from "react";
import { EnquiryCardSkeleton } from "@/components/domain/enquiry-card";
import { PROJECT_BUCKET, publicStorageUrl } from "@/features/home";
import {
  bhkSizes,
  contactLinks,
  extraRows,
  getProject,
  parseProjectSlug,
  priceOf,
  ProjectContactFallback,
  ProjectContactSlot,
  ProjectEnquirySlot,
  ProjectScreen,
} from "@/features/projects";
import { enquiryLinks } from "@/features/property";
import { getSiteSettings, getTranslate } from "@/features/site";
import { formatMonth, formatPrice, type Translate } from "@/lib/format";
import { isPrimeProject } from "@/lib/project-prime";
import { publicEnv } from "@/lib/public-env";

/** What the project strip and its sheet show for the project in focus (ADR-235, plan step 5). */
export type ExplorePanel = {
  slug: string;
  name: string;
  locality: string;
  /** "From ₹85 L · 2 and 3 BHK · Possession Mar 2027", the parts the project has. */
  facts: string;
  /** The full details: the project page's own sections, with the enquiry card as on the page. */
  details: ReactNode;
};

/**
 * The project strip's facts and the sheet's details for one project (ADR-235). The details are the project page's
 * own screen (`ProjectScreen`: price, configurations, floor plans, amenities, specifications, what's around, RERA,
 * builder, brochure, the enquiry card), without its breadcrumb and with a lower heading, so the content lives once.
 * The enquiry card keeps today's rules (sign-in, verified phone, limits); its sign-in links come back to the scene.
 * Call, WhatsApp and Brochure follow the project page's gate (a guest gets buttons that open the sign-in, no number).
 * Null when the project cannot be read.
 */
export async function getExplorePanel(
  slug: string,
  returnPath: string,
): Promise<ExplorePanel | null> {
  const parsed = parseProjectSlug(slug);
  if (parsed === null) return null;
  const result = await getProject(parsed);
  if (result.status === "missing") return null;
  const { project } = result;
  const [translate, settings, locale] = await Promise.all([
    getTranslate(),
    getSiteSettings(),
    getLocale(),
  ]);
  const words = translate as unknown as Translate;

  const facts: string[] = [];
  const price = priceOf(project);
  if (price)
    facts.push(
      translate("explore3d.strip.from", { price: formatPrice(words, locale, price.rupees) }),
    );
  const sizes = bhkSizes(project.bhkOptions);
  if (sizes.length > 0) {
    facts.push(
      translate("projects.page.overview.bhk", {
        sizes: new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(
          sizes.map(String),
        ),
      }),
    );
  }
  if (project.possessionDate !== null) {
    const date = formatMonth(locale, project.possessionDate);
    if (date !== "") facts.push(translate("projects.page.aside.possession", { date }));
  }

  const source = (path: string) =>
    publicStorageUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, PROJECT_BUCKET, path);
  const { signInHref, createAccountHref } = enquiryLinks(returnPath);
  const contact = contactLinks(project.contactPhone);
  const brochureSource = project.brochurePath === null ? null : source(project.brochurePath);
  const siteKey = publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  return {
    slug: project.slug,
    name: project.name,
    locality: project.locality,
    facts: facts.join(" · "),
    details: (
      <ProjectScreen
        project={project}
        imageSources={project.images.map(source)}
        floorPlanSources={project.floorPlans.map(source)}
        plotPhotoSources={project.plotImages.map(source)}
        brochureSource={brochureSource}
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
            />
          </Suspense>
        }
        enquiry={
          <Suspense fallback={<EnquiryCardSkeleton />}>
            <ProjectEnquirySlot
              slug={project.slug}
              developerName={project.developer.name}
              signInHref={signInHref}
              createAccountHref={createAccountHref}
            />
          </Suspense>
        }
        extras={extraRows(
          settings.project_fields.fields,
          project.propertyType,
          project.extraFields,
        )}
        prime={isPrimeProject(settings.project_prime, project)}
        titleAs="h2"
        crumbs={false}
      />
    ),
  };
}
