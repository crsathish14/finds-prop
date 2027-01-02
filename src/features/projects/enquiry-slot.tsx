import { unstable_rethrow } from "next/navigation";
import { InlinePhoneSignIn } from "@/features/auth";
import { getProjectForm, submitProjectForm } from "@/features/forms";
import { maskIndianMobile } from "@/lib/phone";
import { ActionError } from "@/server/actions/normalise-error";
import { logger } from "@/server/logger";
import { visitDateWindow } from "./lead-view";
import { ProjectAssignedForm } from "./project-assigned-form";
import { ProjectLeadCard } from "./project-lead-card.client";
import { ProjectLeadPanel } from "./project-lead-panel.client";
import { hasSentProjectLead } from "./sent-lead";
import { verifiedPhoneDigits } from "./service";

/**
 * The account's verified phone, or null when the visitor is not signed in with a phone (or the token
 * cannot be read: the gate is the safe answer). Only the token is read, not the user's roles.
 */
export async function accountPhone(): Promise<string | null> {
  try {
    return await verifiedPhoneDigits();
  } catch (error) {
    // Next.js uses thrown signals for prerendering and redirects; they are not failures to read.
    unstable_rethrow(error);
    // `verifiedPhoneDigits` refuses a visitor without a phone with FORBIDDEN: that is the normal gate.
    if (error instanceof ActionError && error.code === "FORBIDDEN") return null;
    logger.error("the visitor's phone could not be read, the enquiry shows the gate", {});
    return null;
  }
}

/**
 * The enquiry card beside a project's details. Who is looking decides what it shows, so it is read here,
 * in its own piece, and the page puts it behind a Suspense boundary: the details are not held back by
 * the sign-in check (the card has a skeleton while it waits). A visitor who is not signed in with a
 * phone sees the gate; one who is sees the project's form with the account's phone locked in: the
 * assigned form when the project shows one (BR-49), else the built-in Enquire / Site visit card. The built-in card
 * starts as "sent" when this customer already sent one for the project, with a way to send another (ADR-225).
 */
export async function ProjectEnquirySlot({
  slug,
  developerName,
  siteKey,
}: {
  slug: string;
  developerName: string;
  /** The site key of the human check the sign-in's number step uses. */
  siteKey: string | undefined;
}) {
  const digits = await accountPhone();
  if (digits === null) {
    return <ProjectLeadCard state="signed_out" signIn={<InlinePhoneSignIn siteKey={siteKey} />} />;
  }
  // The form is read only for a visitor who may use it. A failed or unusable read gives no form, and
  // the built-in card is shown: the enquiry must never be lost to a broken form.
  const form = await getProjectForm(slug);
  if (form !== null) {
    return (
      <ProjectAssignedForm
        form={form}
        slug={slug}
        developerName={developerName}
        phone={maskIndianMobile(`+${digits}`)}
        send={submitProjectForm}
      />
    );
  }
  const alreadySent = await hasSentProjectLead(slug);
  // The window is counted from the moment the page is made, after the session is read.
  const { min, max } = visitDateWindow(new Date());
  return (
    <ProjectLeadPanel
      slug={slug}
      alreadySent={alreadySent}
      developerName={developerName}
      phone={maskIndianMobile(`+${digits}`)}
      visitDateMin={min}
      visitDateMax={max}
    />
  );
}
