import type { ReactNode } from "react";
import { getFeatureFlags } from "@/features/site";
import { getSessionView } from "@/server/auth/get-session-view";
import { EnquiryList, SharedList } from "./enquiry-list";
import { getSentEnquiries, getSharedWithBuilder } from "./queries";

/**
 * The My enquiries tab of the dashboard (S5-T03): the enquiries the visitor sent, newest first. With
 * none, the tab shows its empty state (the fallback the page gives). It renders at request time, so
 * the "sent … ago" words are as of now. While `FLAG_BUYER_INTEREST` is on, a line above the list says each time the
 * admin shared the customer with a builder or agent (ADR-226); there is no line before a share.
 */
export async function MyEnquiriesTab({ fallback }: { fallback: ReactNode }) {
  const session = await getSessionView();
  if (!session) return fallback;
  const [{ enquiries, now }, shares] = await Promise.all([
    getSentEnquiries(session.userId),
    getFeatureFlags().buyerInterest ? getSharedWithBuilder() : Promise.resolve([]),
  ]);
  if (enquiries.length === 0 && shares.length === 0) return fallback;
  return (
    <div className="flex flex-col gap-3">
      {shares.length > 0 ? <SharedList shares={shares} /> : null}
      {enquiries.length > 0 ? <EnquiryList enquiries={enquiries} now={now} /> : null}
    </div>
  );
}
