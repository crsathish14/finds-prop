import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { adminClient, visitorClient } from "./support/clients";
import {
  createBuilderRecord,
  grantRole,
  removeTestAdmin,
  removeTestUser,
  signInTestAdmin,
  signInTestCustomer,
  type TestUser,
} from "./support/users";

// Outside a request there is no cookie or header store; the stores below take their clients directly.
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({ getAll: () => [], set: () => undefined }),
}));

const { inboxStore } = await import("@/features/leads/service");
const { saveInboxLead, sendInboxLead, discardInboxLead, checkInboxDuplicates } =
  await import("@/features/leads/inbox-service");
const { readInboxPage, readLeadsPage, readLeadCounts } = await import("@/features/leads/queries");
const { inboxFilterSchema, leadFilterSchema, saveInboxLeadSchema } =
  await import("@/features/leads/schemas");
const { ActionError } = await import("@/server/actions/normalise-error");

const RUN = randomUUID().slice(0, 8);
const CAMPAIGN = `it-inbox-${RUN}`;

async function failureOf(run: () => Promise<unknown>) {
  try {
    await run();
  } catch (error) {
    if (error instanceof ActionError) return error;
    throw error;
  }
  throw new Error("expected the call to fail");
}

describe("IT-lead-inbox: the admin's Lead inbox against a real database (ADR-229)", () => {
  const admin = adminClient();
  let staff: TestUser;
  let builder: TestUser;
  let projectId: string;
  const typed = (extra: Record<string, unknown> = {}) =>
    saveInboxLeadSchema.parse({
      projectId,
      kind: "enquiry",
      visitDate: "",
      name: `Inbox Lead ${RUN}`,
      phone: "98765 43210",
      email: "inbox.lead@example.test",
      message: "Wants a 2 BHK",
      source: "meta_ad",
      campaign: CAMPAIGN,
      idempotencyKey: randomUUID(),
      ...extra,
    });

  beforeAll(async () => {
    staff = await signInTestAdmin();
    builder = await signInTestCustomer();
    await grantRole(builder.userId, "builder");
    const builderId = await createBuilderRecord(builder.userId, { active: true });
    const project = await admin
      .from("projects")
      .insert({
        slug: `it-inbox-${RUN}`,
        name: `Inbox Integration Project ${RUN}`,
        builder_id: builderId,
        locality: "Integration Test Locality",
        moderation: "approved",
        published: true,
        moderated_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (project.error) throw new Error(`Could not create the project (${project.error.code})`);
    projectId = project.data.id;
  });

  afterAll(async () => {
    await admin.from("lead_inbox").delete().eq("campaign", CAMPAIGN);
    await admin.from("project_leads").delete().eq("project_id", projectId);
    await admin.from("projects").delete().eq("id", projectId);
    await removeTestUser();
    await removeTestAdmin();
  });

  it("saves a typed lead as waiting, sends it once, and the builder then sees it like any lead", async () => {
    const store = inboxStore(staff.client);
    const { inboxId } = await saveInboxLead(store, typed());

    const waiting = await readInboxPage(staff.client, inboxFilterSchema.parse({}));
    expect(waiting.leads.find((lead) => lead.id === inboxId)).toMatchObject({
      state: "waiting",
      source: "meta_ad",
      phone: "919876543210",
      projectName: `Inbox Integration Project ${RUN}`,
    });
    expect((await readLeadCounts(staff.client)).waiting).toBeGreaterThanOrEqual(1);

    // Nothing reaches the builder before it is sent.
    const before = await readLeadsPage(builder.client, leadFilterSchema.parse({}));
    expect(before.leads.some((lead) => lead.name === `Inbox Lead ${RUN}`)).toBe(false);

    const onSent = vi.fn();
    const { leadId } = await sendInboxLead(store, { id: inboxId }, onSent);
    expect(onSent).toHaveBeenCalledExactlyOnceWith(leadId);

    const seen = await readLeadsPage(builder.client, leadFilterSchema.parse({}));
    const theirs = seen.leads.find((lead) => lead.id === leadId);
    expect(theirs).toMatchObject({ name: `Inbox Lead ${RUN}`, status: "new" });
    expect(theirs).not.toHaveProperty("source");

    const adminSees = await readLeadsPage(
      staff.client,
      leadFilterSchema.parse({ project: projectId }),
      { withSource: true },
    );
    expect(adminSees.leads.find((lead) => lead.id === leadId)).toMatchObject({
      source: "meta_ad",
      campaign: CAMPAIGN,
    });

    const again = await failureOf(() => sendInboxLead(store, { id: inboxId }, vi.fn()));
    expect(again.code).toBe("CONFLICT");
  });

  it("warns about a duplicate: the lead just sent counts for this project and phone", async () => {
    const duplicates = await checkInboxDuplicates(inboxStore(staff.client), {
      projectId,
      phone: "919876543210",
    });
    expect(duplicates.lastLeadAt).not.toBeNull();
  });

  it("refuses to send a lead without a project, and discards it with a reason", async () => {
    const store = inboxStore(staff.client);
    const { inboxId } = await saveInboxLead(store, typed({ projectId: "", source: "whatsapp" }));
    const refused = await failureOf(() => sendInboxLead(store, { id: inboxId }, vi.fn()));
    expect(refused).toMatchObject({
      code: "VALIDATION",
      fieldErrors: { projectId: [{ key: "validation.required" }] },
    });
    await discardInboxLead(store, { id: inboxId, reason: "spam" });
    const discarded = await readInboxPage(
      staff.client,
      inboxFilterSchema.parse({ state: "discarded" }),
    );
    expect(discarded.leads.find((lead) => lead.id === inboxId)).toMatchObject({
      state: "discarded",
      discardReason: "spam",
    });
  });

  it("gives a builder and a visitor nothing of the inbox, and refuses their writes", async () => {
    expect((await readInboxPage(builder.client, inboxFilterSchema.parse({}))).total).toBe(0);
    const refused = await failureOf(() => saveInboxLead(inboxStore(builder.client), typed()));
    expect(refused.code).toBe("FORBIDDEN");
    await expect(readInboxPage(visitorClient(), inboxFilterSchema.parse({}))).rejects.toBeTruthy();
  });
});
