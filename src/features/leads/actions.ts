"use server";

import { after } from "next/server";
import { notifyEnquiryMail } from "@/features/enquiry-mail";
import { createLeadMailFinder } from "@/features/projects";
import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import {
  checkInboxDuplicatesConfig,
  deleteAdFormConfig,
  discardInboxLeadConfig,
  loadMoreInboxConfig,
  loadMoreLeadsConfig,
  loadMoreMyLeadsConfig,
  loadMoreSubmissionsConfig,
  saveAdFormConfig,
  saveInboxLeadConfig,
  sendInboxLeadConfig,
  setLeadStatusConfig,
  setMyLeadStatusConfig,
} from "./action-config";
import { deleteAdForm as removeAdForm, saveAdForm as storeAdForm } from "./ad-form-service";
import { decodeCursor } from "./cursor";
import {
  checkInboxDuplicates as readInboxDuplicates,
  discardInboxLead as discardLead,
  saveInboxLead as saveLead,
  sendInboxLead as sendLead,
} from "./inbox-service";
import { changeLeadStatus } from "./lead-service";
import { getInboxPage, getLeadsPage, getSubmissionsPage } from "./queries";
import { createAdFormStore, createInboxStore, createLeadStore } from "./service";

/** Sets a lead's state (New, Contacted, Closed), as the signed-in super admin. The state is the only thing about a lead that can change (BR-47). */
export const setLeadStatus = defineAction({
  ...setLeadStatusConfig,
  handler: async ({ input, session, log }) => {
    // defineAction has already refused anyone who is not a super admin; this keeps the type honest.
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await changeLeadStatus(await createLeadStore(), input);
    log.info("lead state changed", { leadId: done.leadId, status: done.status });
    return done;
  },
});

/** A cursor this list did not make would quietly give the first page again, so it is refused. */
function requireCursor(after: string | undefined): void {
  if (after !== undefined && decodeCursor(after) === null) {
    throw new ActionError("VALIDATION", "The page cursor is not valid", {
      fieldErrors: { after: [{ key: "validation.invalid" }] },
    });
  }
}

/** The next page of project leads after the cursor the last page gave, for "Show more". */
export const loadMoreLeads = defineAction({
  ...loadMoreLeadsConfig,
  handler: async ({ input, session }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    requireCursor(input.after);
    return getLeadsPage(input, { withSource: true });
  },
});

/** The next page of form submissions after the cursor the last page gave, for "Show more". */
export const loadMoreSubmissions = defineAction({
  ...loadMoreSubmissionsConfig,
  handler: async ({ input, session }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    requireCursor(input.after);
    return getSubmissionsPage(input);
  },
});

/**
 * The Lead inbox (ADR-229), for the super admin. A lead typed in, or a waiting one corrected: answers its inbox id.
 */
export const saveInboxLead = defineAction({
  ...saveInboxLeadConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await saveLead(await createInboxStore(), input);
    log.info(input.id ? "inbox lead corrected" : "inbox lead saved", { inboxId: done.inboxId });
    return done;
  },
});

/**
 * Sends a waiting inbox lead to its project's builder. Once the project lead is stored, the builder's mail is handed
 * over after the answer, by id only (ADR-188); the person gets no confirmation (the mail finder knows an inbox lead).
 */
export const sendInboxLead = defineAction({
  ...sendInboxLeadConfig,
  handler: async ({ input, session, requestId, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await sendLead(await createInboxStore(), input, (leadId) =>
      after(() =>
        notifyEnquiryMail(
          { kind: "project_lead.received", leadId },
          createLeadMailFinder(requestId),
          requestId,
        ),
      ),
    );
    log.info("inbox lead sent to the builder", { inboxId: done.inboxId, leadId: done.leadId });
    return done;
  },
});

/** Discards a waiting inbox lead with its reason. */
export const discardInboxLead = defineAction({
  ...discardInboxLeadConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await discardLead(await createInboxStore(), input);
    log.info("inbox lead discarded", { inboxId: done.inboxId, reason: input.reason });
    return done;
  },
});

/** The duplicate warning: the newest lead for the project and phone in 30 days, and the other waiting ones. */
export const checkInboxDuplicates = defineAction({
  ...checkInboxDuplicatesConfig,
  handler: async ({ input, session }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return readInboxDuplicates(await createInboxStore(), input);
  },
});

/** The next page of the Lead inbox after the cursor the last page gave, for "Show more". */
export const loadMoreInbox = defineAction({
  ...loadMoreInboxConfig,
  handler: async ({ input, session }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    requireCursor(input.after);
    return getInboxPage(input);
  },
});

/**
 * The builder's own lead actions (S7-T03). They run as the signed-in builder through their own session, so the
 * database decides whose leads they see and change: only the leads of their own projects, and only the state.
 */

/** Sets a lead's state (New, Contacted, Closed) on one of the builder's own leads. The state is the only thing about a lead that can change (BR-47). */
export const setMyLeadStatus = defineAction({
  ...setMyLeadStatusConfig,
  handler: async ({ input, session, log }) => {
    // defineAction has already refused anyone who is not a builder; this keeps the type honest.
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await changeLeadStatus(await createLeadStore(), input);
    log.info("lead state changed by a builder", { leadId: done.leadId, status: done.status });
    return done;
  },
});

/** The next page of the builder's project leads after the cursor the last page gave, for "Show more". */
export const loadMoreMyLeads = defineAction({
  ...loadMoreMyLeadsConfig,
  handler: async ({ input, session }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    requireCursor(input.after);
    return getLeadsPage(input);
  },
});

/** Links a Meta or Google lead form to a project, or changes a link (ADR-229 part B), as the signed-in super admin. */
export const saveAdForm = defineAction({
  ...saveAdFormConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await storeAdForm(await createAdFormStore(), input);
    log.info(input.id ? "ad form link changed" : "ad form linked", { adFormId: done.adFormId });
    return done;
  },
});

/** Removes a link. Leads that already came in keep their project. */
export const deleteAdForm = defineAction({
  ...deleteAdFormConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await removeAdForm(await createAdFormStore(), input);
    log.info("ad form link removed", { adFormId: done.adFormId });
    return done;
  },
});
