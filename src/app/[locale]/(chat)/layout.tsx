import type { ReactNode } from "react";
import { AnalyticsHost, ClarityHost } from "@/features/analytics";
import { CompareBar } from "@/features/compare";
import { InterestNoticeHost } from "@/features/buyer-interest";
import { publicEnv } from "@/lib/public-env";
import { getFeatureFlags, PublicHeader } from "@/features/site";

// The AI search page has the site header and the compare bar, but no footer (owner, 24 Nov 2026, ADR-185) and no bottom
// bar on phones (owner, 28 Nov 2026): the conversation and its message box are the page, and bars around them get in
// the way. Below lg the chat is a pager exactly one screen under the header (ADR-220), so the page is not forced to be
// taller than its content there.
export default function ChatLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicHeader />
      <div className="flex flex-col lg:min-h-dvh">{children}</div>
      <CompareBar />
      {/* The buyer interest call-back notice (ADR-226), only while FLAG_BUYER_INTEREST is on. */}
      {getFeatureFlags().buyerInterest ? <InterestNoticeHost /> : null}
      {/* Google Analytics (ADR-230) and the Meta Pixel (ADR-243): one cookie question, then the tags once accepted; only
          where an id is set (production). */}
      {publicEnv.NEXT_PUBLIC_GA_MEASUREMENT_ID || publicEnv.NEXT_PUBLIC_META_PIXEL_ID ? (
        <AnalyticsHost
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
