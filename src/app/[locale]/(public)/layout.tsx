import type { ReactNode } from "react";
import { CompareBar } from "@/features/compare";
import { InterestNoticeHost } from "@/features/buyer-interest";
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
    </>
  );
}
