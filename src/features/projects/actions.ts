"use server";

import { after } from "next/server";
import { notifyEnquiryMail } from "@/features/enquiry-mail";
import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import { sendMetaConversion } from "@/server/meta-capi";
import { submitProjectLeadConfig, trackProjectEventConfig } from "./action-config";
import { recordProjectEvent, submitLead } from "./lead-service";
import {
  createLeadMailFinder,
  createProjectWriteStore,
  currentVisitor,
  verifiedPhoneDigits,
} from "./service";

/**
 * Sends a lead for a project: an enquiry or a request for a site visit. The caller is a signed-in
 * visitor with a verified phone; the number stored is the account's own, and nothing in the form says
 * who the visitor is (R-BE-03). The lead keeps the account from the session, so it shows in the customer's My
 * enquiries and the project page knows it was sent (ADR-225). It answers only that the request was received. Once the lead is stored, the mails
 * about it (to the builder, and a confirmation to the visitor who typed an email) are handed over after the answer,
 * by id only (ADR-188); a failure there is logged and never changes the answer. When the visitor accepted the cookie
 * question, Meta's Conversions API gets the same `Lead` or `Schedule` the browser sends, with the form's key as the
 * event id (ADR-245), also after the answer.
 */
export const submitProjectLead = defineAction({
  ...submitProjectLeadConfig,
  handler: async ({ input, session, requestId, log }) => {
    // defineAction has already refused a visitor with no verified phone; this keeps the type honest.
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const { leadId } = await submitLead(createProjectWriteStore(requestId), {
      input,
      phone: await verifiedPhoneDigits(),
      visitor: await currentVisitor(),
      userId: session.userId,
      onStored: (storedId) =>
        after(() =>
          notifyEnquiryMail(
            { kind: "project_lead.received", leadId: storedId },
            createLeadMailFinder(requestId),
            requestId,
          ),
        ),
    });
    log.info("project lead stored", { leadId });
    await sendMetaConversion({
      consent: input.adsConsent,
      eventName: input.kind === "site_visit" ? "Schedule" : "Lead",
      eventId: input.idempotencyKey,
      contentType: "project",
      contentId: input.slug,
      requestId,
      route: "submitProjectLead",
    });
    return { received: true as const };
  },
});

/** Records that a project page was opened. Repeats within the hour and projects nobody can see record nothing. */
export const trackProjectEvent = defineAction({
  ...trackProjectEventConfig,
  handler: async ({ input, requestId }) =>
    recordProjectEvent(createProjectWriteStore(requestId), {
      slug: input.slug,
      event: input.event,
      visitor: await currentVisitor(),
    }),
});
