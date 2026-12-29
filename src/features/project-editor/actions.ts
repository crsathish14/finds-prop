"use server";

import { defineAction } from "@/server/actions/define-action";
import { ActionError } from "@/server/actions/normalise-error";
import {
  chatMyProjectConfig,
  chatProjectConfig,
  deleteMyAiReportsConfig,
  reportAiProblemConfig,
  reportMyAiProblemConfig,
  fillMyProjectFromPdfConfig,
  fillProjectFromPdfConfig,
  fillMyProjectFromTextConfig,
  fillProjectFromTextConfig,
  createDraftConfig,
  createMyDraftConfig,
  createMyProjectConfig,
  createProjectConfig,
  deleteDraftConfig,
  deleteMyDraftConfig,
  saveDraftAdminConfig,
  saveDraftStepConfig,
  saveMyDraftStepConfig,
  submitMyProjectConfig,
  submitProjectConfig,
  updateMyProjectConfig,
  updateProjectConfig,
} from "./action-config";
import { runChatRequest } from "./ai-chat-service";
import { deleteMyReports, realChatDeps, saveReport } from "./ai-chat-store.server";
import { runFillRequest, runPdfFillRequest } from "./ai-fill-service";
import { createPdfFillDeps } from "./ai-upload-store.server";
import { removeDraft, saveAdminStep, saveStep, sendProject, startDraft } from "./draft-service";
import { getExtraBoxes, withCleanExtras } from "./extra-fields.server";
import { addProject, saveProject } from "./project-service";
import { createDraftStore, createProjectStore } from "./service";

/** Adds a project for a builder, as the signed-in super admin. It starts in review; media and price trends come after the first save. */
export const createProject = defineAction({
  ...createProjectConfig,
  handler: async ({ input, session, log }) => {
    // defineAction has already refused anyone who is not a super admin; this keeps the type honest.
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await addProject(await createProjectStore("admin"), await withCleanExtras(input));
    log.info("project added by the admin", {
      projectId: done.projectId,
      builderId: input.builderId,
    });
    return done;
  },
});

/** Saves a project, as the signed-in super admin: its boxes, media, enquiry form and price trends. An admin's save needs no new approval. */
export const updateProject = defineAction({
  ...updateProjectConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await saveProject(await createProjectStore("admin"), await withCleanExtras(input));
    log.info("project saved by the admin", { projectId: done.projectId });
    return done;
  },
});

/** Adds a project of the signed-in builder's own (agents included). It starts in review. */
export const createMyProject = defineAction({
  ...createMyProjectConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await addProject(
      await createProjectStore("builder"),
      await withCleanExtras(input),
    );
    log.info("project added by a builder", { projectId: done.projectId });
    return done;
  },
});

/**
 * Saves one of the signed-in builder's own projects. A change sends the project back to review and hides it until it
 * is approved again (BR-41); the answer says where it stands now.
 */
export const updateMyProject = defineAction({
  ...updateMyProjectConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await saveProject(
      await createProjectStore("builder"),
      await withCleanExtras(input),
    );
    log.info("project saved by a builder", {
      projectId: done.projectId,
      moderation: done.moderation,
    });
    return done;
  },
});

/** Starts a draft for the builder the admin names: what steps 1 and 2 gave (ADR-254). */
export const createDraft = defineAction({
  ...createDraftConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await startDraft(await createDraftStore("admin"), input);
    log.info("draft started by the admin", { projectId: done.projectId });
    return done;
  },
});

/** Starts a draft of the signed-in builder's own. The database holds the number of open drafts. */
export const createMyDraft = defineAction({
  ...createMyDraftConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await startDraft(await createDraftStore("builder"), input);
    log.info("draft started by a builder", { projectId: done.projectId });
    return done;
  },
});

/** Saves one step of a draft, as the admin. */
export const saveDraftStep = defineAction({
  ...saveDraftStepConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await saveStep(await createDraftStore("admin"), input, await getExtraBoxes());
    log.info("draft step saved by the admin", { projectId: done.projectId });
    return done;
  },
});

/** Saves the Admin step's boxes of a draft, as the admin: they need no complete project. */
export const saveDraftAdmin = defineAction({
  ...saveDraftAdminConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await saveAdminStep(await createDraftStore("admin"), input);
    log.info("draft admin step saved by the admin", { projectId: done.projectId });
    return done;
  },
});

/** Saves one step of the signed-in builder's own draft. */
export const saveMyDraftStep = defineAction({
  ...saveMyDraftStepConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await saveStep(await createDraftStore("builder"), input, await getExtraBoxes());
    log.info("draft step saved by a builder", { projectId: done.projectId });
    return done;
  },
});

/** Deletes a draft, as the admin. A project that was sent is not a draft and is refused. */
export const deleteDraft = defineAction({
  ...deleteDraftConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await removeDraft(await createDraftStore("admin"), input.projectId);
    log.info("draft deleted by the admin", { projectId: done.projectId });
    return done;
  },
});

/** Deletes one of the signed-in builder's own drafts. The media sweep removes its files. */
export const deleteMyDraft = defineAction({
  ...deleteMyDraftConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await removeDraft(await createDraftStore("builder"), input.projectId);
    log.info("draft deleted by a builder", { projectId: done.projectId });
    return done;
  },
});

/** Sends a complete draft (or rejected project) for approval, as the admin. */
export const submitProject = defineAction({
  ...submitProjectConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await sendProject(
      await createDraftStore("admin"),
      input.projectId,
      await getExtraBoxes(),
    );
    log.info("project sent for approval by the admin", { projectId: done.projectId });
    return done;
  },
});

/** Sends the signed-in builder's own complete draft (or rejected project) for approval. */
export const submitMyProject = defineAction({
  ...submitMyProjectConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const done = await sendProject(
      await createDraftStore("builder"),
      input.projectId,
      await getExtraBoxes(),
    );
    log.info("project sent for approval by a builder", { projectId: done.projectId });
    return done;
  },
});

/** Fills the new project's boxes from the builder's pasted text (ADR-257). Writes nothing: the builder checks and saves. */
export const fillMyProjectFromText = defineAction({
  ...fillMyProjectFromTextConfig,
  handler: async ({ input, session, requestId }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return runFillRequest({ text: input.text, userId: session.userId, requestId });
  },
});

/** The same for the super admin, who is filling a builder's project for them. */
export const fillProjectFromText = defineAction({
  ...fillProjectFromTextConfig,
  handler: async ({ input, session, requestId }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return runFillRequest({ text: input.text, userId: session.userId, requestId });
  },
});

/** Fills the new project's boxes from a brochure PDF the builder has put in their own temporary folder (ADR-258). Writes nothing; the file is deleted after the call. */
export const fillMyProjectFromPdf = defineAction({
  ...fillMyProjectFromPdfConfig,
  handler: async ({ input, session, requestId }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return runPdfFillRequest(
      { path: input.path, text: input.text, userId: session.userId, requestId },
      createPdfFillDeps(),
    );
  },
});

/** The same for the super admin, who is filling a builder's project for them from the builder's brochure. */
export const fillProjectFromPdf = defineAction({
  ...fillProjectFromPdfConfig,
  handler: async ({ input, session, requestId }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return runPdfFillRequest(
      { path: input.path, text: input.text, userId: session.userId, requestId },
      createPdfFillDeps(),
    );
  },
});

/** One turn of the AI chat for a builder (ADR-259). Writes nothing: the page holds the boxes and the builder checks them. */
export const chatMyProject = defineAction({
  ...chatMyProjectConfig,
  handler: async ({ input, session, requestId }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return runChatRequest({ turn: input, userId: session.userId, requestId }, realChatDeps);
  },
});

/** The same for the super admin, who is filling a builder's project for them by chat. */
export const chatProject = defineAction({
  ...chatProjectConfig,
  handler: async ({ input, session, requestId }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    return runChatRequest({ turn: input, userId: session.userId, requestId }, realChatDeps);
  },
});

/** Saves the builder's "Report a problem": the chat, masked, kept 30 days for the super admin only. Never logs the text. */
export const reportMyAiProblem = defineAction({
  ...reportMyAiProblemConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const reportId = await saveReport(input);
    log.info("ai chat problem reported", { reportId });
    return { reportId };
  },
});

/** The same for the super admin, who may report a chat they ran for a builder. */
export const reportAiProblem = defineAction({
  ...reportAiProblemConfig,
  handler: async ({ input, session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const reportId = await saveReport(input);
    log.info("ai chat problem reported", { reportId });
    return { reportId };
  },
});

/** Deletes every report the signed-in builder has sent. */
export const deleteMyAiReports = defineAction({
  ...deleteMyAiReportsConfig,
  handler: async ({ session, log }) => {
    if (!session) throw new ActionError("UNAUTHENTICATED", "Signing in is required.");
    const deleted = await deleteMyReports();
    log.info("ai chat reports deleted by their builder", { deleted });
    return { deleted };
  },
});
