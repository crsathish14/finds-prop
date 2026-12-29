import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { EnquiryCardSkeleton } from "@/components/domain/enquiry-card";
import { AskAboutButton } from "@/features/ai-chat";
import { MetaViewContent } from "@/features/analytics";
import { InterestTracker } from "@/features/buyer-interest";
import { CompareButton } from "@/features/compare";
import { SaveHomeAction } from "@/features/saved";
import { LISTING_BUCKET, publicStorageUrl } from "@/features/home";
import {
  canonicalPropertyPath,
  enquiryLinks,
  EnquiryPanel,
  getProperty,
  metaDescription,
  MobileEnquirySlot,
  parsePropertyAddress,
  perSqftRupees,
  propertyPath,
  PropertyScreen,
  propertyStructuredData,
  PROPERTIES_PATH,
} from "@/features/property";
import { absoluteUrl, breadcrumbList, JsonLd, pageMetadata } from "@/features/seo";
import { getFeatureFlags, getTranslate, SearchLinks } from "@/features/site";
import { publicEnv } from "@/lib/public-env";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const address = parsePropertyAddress(slug);
  const translate = await getTranslate();
  if (address === null) return { title: translate("property.page.notFound.title") };
  const result = await getProperty(address.shortId);
  if (result.status === "missing") return { title: translate("property.page.notFound.title") };
  const { property } = result;
  const cover = property.photos[0];
  return pageMetadata({
    title: property.title,
    description:
      metaDescription(property) ??
      translate("property.page.metaFallback", { title: property.title }),
    path: propertyPath(property.slug, property.shortId),
    siteName: translate("meta.title"),
    image:
      cover === undefined
        ? null
        : publicStorageUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, LISTING_BUCKET, cover.path),
    imageAlt: cover?.alt ?? property.title,
  });
}

/**
 * The property page (S4-T03, ADR-043). The address carries the public id; the home is read by it. An
 * address that is not a slug and an id, or an id no approved home has, is "not found"; a known id
 * with another slug is sent (308) to the canonical address. The enquiry is behind its own Suspense
 * boundaries, so who is signed in never holds back the photos and the details.
 */
export default async function PropertyPage({ params }: PageProps) {
  const { slug } = await params;
  const address = parsePropertyAddress(slug);
  if (address === null) notFound();
  const result = await getProperty(address.shortId);
  if (result.status === "missing") notFound();
  const { property } = result;

  const canonical = canonicalPropertyPath(slug, {
    slug: property.slug,
    shortId: property.shortId,
  });
  if (canonical !== null) permanentRedirect(canonical);

  const { signInHref, createAccountHref } = enquiryLinks(
    propertyPath(property.slug, property.shortId),
  );
  const perSqft = perSqftRupees(property);
  const photoSources = property.photos.map((photo) =>
    publicStorageUrl(publicEnv.NEXT_PUBLIC_SUPABASE_URL, LISTING_BUCKET, photo.path),
  );
  const translate = await getTranslate();
  const url = absoluteUrl(propertyPath(property.slug, property.shortId));

  // `pb-24` leaves room under the last section for the phone's sticky bar (hidden from 1024 px).
  return (
    <>
      <main id="main" className="flex-1 pb-24 lg:pb-0">
        <MetaViewContent
          type="property"
          id={property.shortId}
          category={property.listingType}
          propertyType={property.propertyType}
          price={property.price}
          city={property.city}
        />
        {getFeatureFlags().buyerInterest ? (
          <InterestTracker item={{ kind: "home", key: property.shortId, action: "page_view" }} />
        ) : null}
        <JsonLd data={propertyStructuredData(property, { url, images: photoSources })} />
        <JsonLd
          data={breadcrumbList([
            { name: translate("property.page.crumb.home"), url: absoluteUrl("/") },
            {
              name: translate("property.page.crumb.properties"),
              url: absoluteUrl(PROPERTIES_PATH),
            },
            { name: property.title, url },
          ])}
        />
        <PropertyScreen
          property={property}
          photoSources={photoSources}
          actions={
            <>
              <SaveHomeAction shortId={property.shortId} />
              <AskAboutButton subject={{ kind: "home", shortId: property.shortId }} />
              <CompareButton
                shortId={property.shortId}
                title={property.title}
                cover={photoSources[0] ?? null}
              />
            </>
          }
          enquiry={
            <Suspense fallback={<EnquiryCardSkeleton />}>
              <EnquiryPanel
                shortId={property.shortId}
                signInHref={signInHref}
                createAccountHref={createAccountHref}
              />
            </Suspense>
          }
          mobileEnquiry={
            <Suspense fallback={null}>
              <MobileEnquirySlot
                shortId={property.shortId}
                signInHref={signInHref}
                createAccountHref={createAccountHref}
                rupees={property.price}
                listingType={property.listingType}
                perSqftRupees={perSqft}
              />
            </Suspense>
          }
        />
      </main>
      <SearchLinks page="property" />
    </>
  );
}
