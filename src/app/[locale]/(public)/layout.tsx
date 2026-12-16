import type { ReactNode } from "react";
import { AnalyticsHost, ClarityHost } from "@/features/analytics";
import { CompareBar } from "@/features/compare";
import { InterestNoticeHost } from "@/features/buyer-interest";
import { publicEnv } from "@/lib/public-env";
import { getFeatureFlags, PublicBottomBar, PublicFooter, PublicHeader } from "@/features/site";

// The public pages share the site header, footer and (on phones, where the navigation doc lists it)
// the bottom bar. The compare bar appears on the pages where homes can be chosen, once one is.
export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      {/* Keeps the footer below the fold while the page streams in, so it cannot jump (layout shift). */}
      <div className="flex min-h-dvh flex-col">{children}</div>
      <PublicFooter />
      <PublicBottomBar />
      <CompareBar />
      {/* The buyer interest call-back notice (ADR-226), only while FLAG_BUYER_INTEREST is on. */}
      {getFeatureFlags().buyerInterest ? <InterestNoticeHost /> : null}
      {/* Google Analytics (ADR-230) and the Meta Pixel (ADR-243): one cookie question, then the tags once accepted; only
          where an id is set (production). */}
      {publicEnv.NEXT_PUBLIC_GA_MEASUREMENT_ID || publicEnv.NEXT_PUBLIC_META_PIXEL_ID ? (
        <AnalyticsHost
          aboveBottomBar
          measurementId={publicEnv.NEXT_PUBLIC_GA_MEASUREMENT_ID}
          pixelId={publicEnv.NEXT_PUBLIC_META_PIXEL_ID}
        />
      ) : null}
      {/* Microsoft Clarity (owner decision, 15 Dec 2026): the tag on every public page, only where its project id is set. */}
      {publicEnv.NEXT_PUBLIC_CLARITY_PROJECT_ID ? (
        <ClarityHost projectId={publicEnv.NEXT_PUBLIC_CLARITY_PROJECT_ID} />
      ) : null}
    </>
  );
}
