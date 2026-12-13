import type { Metadata } from "next";
import { Container } from "@/components/layout/container";
import { AnalyticsChoiceControl } from "@/features/analytics";
import { LegalPage, getLegalDocument, legalMetadata } from "@/features/legal";
import { getTranslate } from "@/features/site";
import { publicEnv } from "@/lib/public-env";

export async function generateMetadata(): Promise<Metadata> {
  const [translate, document] = await Promise.all([getTranslate(), getLegalDocument("cookies")]);
  return legalMetadata("cookies", translate, document);
}

/**
 * The cookies page (S5-T06, ADR-053, ADR-151): the shared legal reading layout with the text the admin published, or the
 * text in code until there is one.
 */
export default async function Page() {
  const document = await getLegalDocument("cookies");
  return (
    <main id="main" className="flex-1">
      <LegalPage kind="cookies" document={document} />
      {/* Where Google Analytics (ADR-230) or the Meta Pixel (ADR-243) runs, the visitor can change their answer here. */}
      {publicEnv.NEXT_PUBLIC_GA_MEASUREMENT_ID || publicEnv.NEXT_PUBLIC_META_PIXEL_ID ? (
        <Container className="pb-8">
          <AnalyticsChoiceControl />
        </Container>
      ) : null}
    </main>
  );
}
