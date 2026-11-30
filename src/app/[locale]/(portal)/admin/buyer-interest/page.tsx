import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  BuyerInterestBoard,
  closeInterestAction,
  getBuyerInterestRows,
  shareInterestAction,
} from "@/features/buyer-interest";
import { getFeatureFlags, getTranslate } from "@/features/site";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.buyerInterest.metaTitle") };
}

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

/**
 * The admin's Buyer interest page (ADR-226), under Leads in the admin menu, only while `FLAG_BUYER_INTEREST` is on.
 * The address names the tab (`?tab=closed`; anything else is Open). The rows are read as the signed-in admin; the role
 * gate in the layout has already sent anyone else away, and the database function checks again.
 */
export default async function BuyerInterestPage({ searchParams }: PageProps) {
  if (!getFeatureFlags().buyerInterest) notFound();
  const tab = first((await searchParams).tab) === "closed" ? "closed" : "open";
  const { rows, now } = await getBuyerInterestRows(tab === "closed");
  return (
    <BuyerInterestBoard
      tab={tab}
      rows={rows}
      now={now}
      actions={{ share: shareInterestAction, close: closeInterestAction }}
    />
  );
}
