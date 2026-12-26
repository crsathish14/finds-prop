import { readdirSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * S8-T04 (ADR-125): the inventory of who may call each Server Action. The access level is written in
 * each feature's `action-config.ts` and spread into its `actions.ts`, so the table is read from the
 * source, not from the running modules. Adding an action, or changing who may call one, fails here
 * until the list below is changed on purpose, where a reviewer sees it.
 */
type Level = "none" | "user" | "verified-phone" | "builder" | "super_admin";

const featuresFolder = fileURLToPath(new URL("../../../features/", import.meta.url));

function readLevel(text: string): Level | undefined {
  const match = /auth:\s*(?:"([\w-]+)"|\{\s*role:\s*"([\w-]+)"\s+as const\s*\})/.exec(text);
  const found = match?.[1] ?? match?.[2];
  return found as Level | undefined;
}

/** "feature/exportName" to access level, for every defineAction in every feature's actions.ts. */
function readInventory(): { table: Record<string, Level>; declared: number; unresolved: string[] } {
  const table: Record<string, Level> = {};
  const unresolved: string[] = [];
  let declared = 0;
  for (const feature of readdirSync(featuresFolder)) {
    const actionsPath = `${featuresFolder}${feature}/actions.ts`;
    if (!existsSync(actionsPath)) continue;
    const configPath = `${featuresFolder}${feature}/action-config.ts`;
    const configText = existsSync(configPath) ? readFileSync(configPath, "utf8") : "";
    const actionsText = readFileSync(actionsPath, "utf8");
    declared += actionsText.match(/defineAction\(/g)?.length ?? 0;

    const actionPattern = /export const (\w+)\s*=\s*defineAction\(\{([\s\S]*?)\n\}\);/g;
    for (const [, exportName, body] of actionsText.matchAll(actionPattern)) {
      const key = `${feature}/${exportName}`;
      let level = readLevel(body ?? "");
      const spread = /\.\.\.(\w+)/.exec(body ?? "")?.[1];
      if (!level && spread) {
        const configPattern = new RegExp(`export const ${spread}\\s*=\\s*\\{([\\s\\S]*?)\\n\\}`);
        level = readLevel(configPattern.exec(configText)?.[1] ?? "");
      }
      if (level) table[key] = level;
      else unresolved.push(key);
    }
  }
  return { table, declared, unresolved };
}

const EXPECTED: Record<string, Level> = {
  "ai-chat/readChatCardsAction": "none",
  "ai-chat/confirmChatProposal": "verified-phone",
  "ai-assistant/saveAiAssistant": "super_admin",
  "builder-ai-admin/reviewAiProblem": "super_admin",
  "builder-ai-admin/deleteAiProblem": "super_admin",
  "builder-ai-admin/setBuilderAiBlock": "super_admin",
  "auth/sendPhoneCode": "none",
  "auth/verifyPhoneCode": "none",
  "auth/saveProfileName": "user",
  "auth/addEmail": "verified-phone",
  "auth/resendEmailLink": "verified-phone",
  "auth/signOut": "none",
  "builder-research/readBuilderPagesAgain": "super_admin",
  "buyer-interest/answerInterestNoticeAction": "user",
  "buyer-interest/closeInterestAction": "super_admin",
  "buyer-interest/nextInterestNoticeAction": "user",
  "buyer-interest/recordInterestAction": "user",
  "buyer-interest/setBuilderContactAction": "user",
  "buyer-interest/shareInterestAction": "super_admin",
  "builder-research/readMyPagesAgain": "builder",
  "builder-research/saveBuilderResearchPages": "super_admin",
  "builder-research/saveMyResearchPages": "builder",
  "builders/inviteBuilder": "super_admin",
  "builders/resendInvitation": "super_admin",
  "builders/setBuilderActive": "super_admin",
  "builders/updateBuilder": "super_admin",
  "builders/updateMyProfile": "builder",
  "crm/saveCrmIntegration": "super_admin",
  "crm/deleteCrmIntegration": "super_admin",
  "crm/testCrmIntegration": "super_admin",
  "crm/retryCrmDelivery": "super_admin",
  "agents/revealAgentContact": "verified-phone",
  "builder-page/revealBuilderContact": "verified-phone",
  "enquiries/sendEnquiry": "verified-phone",
  "explore/loadExploreFloors": "none",
  // The admin's "3D building" box (ADR-237 part 2).
  "explore/saveProjectElevation": "super_admin",
  "explore/undoProjectElevation": "super_admin",
  "explore/removeProjectElevation": "super_admin",
  "enquiries/setEnquiryStatus": "verified-phone",
  "form-builder/createForm": "super_admin",
  "form-builder/updateForm": "super_admin",
  "form-builder/setFormActive": "super_admin",
  "form-builder/duplicateForm": "super_admin",
  "form-builder/deleteForm": "super_admin",
  "forms/submitForm": "none",
  "forms/submitProjectForm": "verified-phone",
  "leads/setLeadStatus": "super_admin",
  "leads/loadMoreLeads": "super_admin",
  "leads/loadMoreSubmissions": "super_admin",
  "leads/saveInboxLead": "super_admin",
  "leads/sendInboxLead": "super_admin",
  "leads/discardInboxLead": "super_admin",
  "leads/checkInboxDuplicates": "super_admin",
  "leads/loadMoreInbox": "super_admin",
  "leads/saveAdForm": "super_admin",
  "leads/deleteAdForm": "super_admin",
  "leads/setMyLeadStatus": "builder",
  "legal/saveLegal": "super_admin",
  "mail-templates/saveMailTemplate": "super_admin",
  "leads/loadMoreMyLeads": "builder",
  "listings/createListingDraft": "verified-phone",
  "listings/saveContactEmail": "verified-phone",
  "listings/saveListingDraft": "verified-phone",
  "listings/deleteListingDraft": "verified-phone",
  "listings/submitListing": "verified-phone",
  "listings/closeListing": "verified-phone",
  "listings/deleteListing": "verified-phone",
  "listings/saveListingChanges": "verified-phone",
  "listings/setListingLocation": "verified-phone",
  "media/requestPhotoUpload": "verified-phone",
  "media/finalizePhoto": "verified-phone",
  "media/removePhoto": "verified-phone",
  "moderation/moderateListing": "super_admin",
  "moderation/loadMoreListings": "super_admin",
  "project-editor/chatMyProject": "builder",
  "project-editor/chatProject": "super_admin",
  "project-editor/reportMyAiProblem": "builder",
  "project-editor/reportAiProblem": "super_admin",
  "project-editor/deleteMyAiReports": "builder",
  "project-editor/createProject": "super_admin",
  "project-editor/updateProject": "super_admin",
  "project-editor/createMyProject": "builder",
  "project-editor/updateMyProject": "builder",
  "project-editor/createDraft": "super_admin",
  "project-editor/createMyDraft": "builder",
  "project-editor/saveDraftAdmin": "super_admin",
  "project-editor/saveDraftStep": "super_admin",
  "project-editor/saveMyDraftStep": "builder",
  "project-editor/deleteDraft": "super_admin",
  "project-editor/deleteMyDraft": "builder",
  "project-editor/fillMyProjectFromPdf": "builder",
  "project-editor/fillMyProjectFromText": "builder",
  "project-editor/fillProjectFromPdf": "super_admin",
  "project-editor/fillProjectFromText": "super_admin",
  "project-editor/submitProject": "super_admin",
  "project-editor/submitMyProject": "builder",
  "project-moderation/moderateProject": "super_admin",
  "project-moderation/deleteProject": "super_admin",
  "project-moderation/reviewReraNumber": "super_admin",
  "projects/submitProjectLead": "verified-phone",
  "projects/trackProjectEvent": "none",
  "sponsored/trackSponsorEvent": "none",
  "saved/saveHomeAction": "verified-phone",
  "saved/unsaveHomeAction": "verified-phone",
  "saved/saveProjectAction": "verified-phone",
  "saved/unsaveProjectAction": "verified-phone",
  "saved/readSavedHomes": "none",
  "site-content/saveHeader": "super_admin",
  "site-content/saveHero": "super_admin",
  "site-content/saveCareersPage": "super_admin",
  "site-content/saveHomepage": "super_admin",
  "site-content/saveFooter": "super_admin",
  "site-content/saveSponsors": "super_admin",
  "site-content/saveContentModules": "super_admin",
  "site-content/saveDisclaimers": "super_admin",
  "site-content/saveProjectFields": "super_admin",
  "site-content/saveTopDevelopers": "super_admin",
  "site-content/saveProjectPrime": "super_admin",
  "site-content/saveSearchLinks": "super_admin",
  // The builders and agents the Featured card and the Developer spotlight draw from (ADR-191).
  "site-content/saveSponsoredBuilders": "super_admin",
  "content-categories/createContentCategory": "super_admin",
  "content-categories/updateContentCategory": "super_admin",
  "content-categories/setContentCategoryActive": "super_admin",
  "content-categories/deleteContentCategory": "super_admin",
  "blog/createBlogPost": "super_admin",
  "blog/createBlogPostFromMarkdown": "super_admin",
  "blog/updateBlogPost": "super_admin",
  "blog/setBlogCover": "super_admin",
  "blog/publishBlogPost": "super_admin",
  "blog/unpublishBlogPost": "super_admin",
  "blog/archiveBlogPost": "super_admin",
  "blog/trashBlogPost": "super_admin",
  "blog/restoreBlogPost": "super_admin",
  "feedback/sendFeedback": "builder",
  "feedback/setFeedbackReviewed": "super_admin",
  "faq/createFaq": "super_admin",
  "faq/updateFaq": "super_admin",
  "faq/publishFaq": "super_admin",
  "faq/unpublishFaq": "super_admin",
  "faq/trashFaq": "super_admin",
  "faq/restoreFaq": "super_admin",
  "faq/reorderFaqs": "super_admin",
  "careers/createJobPosting": "super_admin",
  "careers/updateJobPosting": "super_admin",
  "careers/openJobPosting": "super_admin",
  "careers/closeJobPosting": "super_admin",
  "careers/unpublishJobPosting": "super_admin",
  "careers/trashJobPosting": "super_admin",
  "careers/restoreJobPosting": "super_admin",
  "staff-auth/startStaffGoogleSignIn": "none",
  "units/addUnit": "super_admin",
  "units/updateUnit": "super_admin",
  "units/deleteUnit": "super_admin",
  "units/loadMoreUnits": "super_admin",
  "units/addMyUnit": "builder",
  "units/updateMyUnit": "builder",
  "units/deleteMyUnit": "builder",
  "units/loadMoreMyUnits": "builder",
};

/** Why each action that needs no sign-in is open. A new open action needs a reason written here. */
const OPEN_BY_DESIGN: Record<string, string> = {
  "ai-chat/readChatCardsAction":
    "a read of at most three public cards for an answer's references; the public pages' own cached reads",
  "auth/sendPhoneCode": "the visitor is not signed in yet; rate limited by phone and address",
  "auth/verifyPhoneCode": "this is the step that signs the visitor in; rate limited",
  "auth/signOut": "ends the caller's own session and does nothing when there is none",
  "explore/loadExploreFloors":
    "a live project's free, held and sold flats per floor, open to guests like the project page; the cached public read, no prices",
  "forms/submitForm": "the public contact and lead forms; Turnstile, rate limit and idempotency",
  "projects/trackProjectEvent": "a counter for public project pages; stores no personal data",
  "sponsored/trackSponsorEvent":
    "a counter for the paid placements; live sponsors only, rate limited, the visitor hash kept for the day only",
  "saved/readSavedHomes": "answers who is signed in; a visitor gets an empty list and no error",
  "staff-auth/startStaffGoogleSignIn":
    "starts the Google redirect; eligibility is decided in the callback",
};

describe("UT-action-access: who may call each Server Action (S8-T04, ADR-125)", () => {
  const { table, declared, unresolved } = readInventory();

  it("finds the access level of every defineAction, so none can be skipped", () => {
    expect(unresolved).toEqual([]);
    expect(Object.keys(table).length).toBe(declared);
  });

  it("holds the counts by level: 97 super_admin, 21 builder, 25 verified-phone, 10 none, 5 user", () => {
    const counts = { none: 0, user: 0, "verified-phone": 0, builder: 0, super_admin: 0 };
    for (const level of Object.values(table)) counts[level] += 1;
    expect(counts).toEqual({
      super_admin: 97,
      builder: 21,
      "verified-phone": 25,
      none: 10,
      user: 5,
    });
    expect(Object.keys(table)).toHaveLength(158);
  });

  it("matches the written list: a new action or a changed level must be changed here on purpose", () => {
    expect(table).toEqual(EXPECTED);
  });

  it("explains every action that needs no sign-in, and only those", () => {
    const open = Object.keys(table).filter((key) => table[key] === "none");
    expect(open.sort()).toEqual(Object.keys(OPEN_BY_DESIGN).sort());
    for (const reason of Object.values(OPEN_BY_DESIGN)) expect(reason.length).toBeGreaterThan(10);
  });

  it("keeps every admin and builder action behind a role, never behind a plain sign-in", () => {
    for (const key of Object.keys(table)) {
      const name = key.split("/")[1] ?? "";
      if (/My[A-Z]/.test(name)) expect(table[key], key).toBe("builder");
    }
  });
});
