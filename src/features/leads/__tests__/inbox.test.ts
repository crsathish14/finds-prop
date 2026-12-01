import { describe, expect, it, vi } from "vitest";
import {
  checkInboxDuplicates,
  discardInboxLead,
  mapInboxError,
  saveInboxLead,
  sendInboxLead,
  type InboxStore,
} from "../inbox-service";
import {
  discardInboxLeadSchema,
  inboxDuplicatesSchema,
  inboxFilterSchema,
  saveInboxLeadSchema,
} from "../schemas";
import { toInboxViews, toLeadViews, type InboxDbRow, type LeadDbRow } from "../view";

const INBOX_ID = "00000000-0000-4000-8000-000000000001";
const PROJECT_ID = "00000000-0000-4000-8000-000000000002";
const LEAD_ID = "00000000-0000-4000-8000-000000000003";
const KEY = "00000000-0000-4000-8000-000000000004";

const TYPED = {
  projectId: PROJECT_ID,
  kind: "enquiry",
  visitDate: "",
  name: "  Ravi Kumar ",
  phone: "+91 98765-43210",
  email: " ravi@example.test ",
  message: "",
  source: "meta_ad",
  campaign: " Dec campaign ",
  idempotencyKey: KEY,
};

function fakeStore(overrides: Partial<InboxStore> = {}): InboxStore {
  return {
    save: vi.fn(async () => ({ id: INBOX_ID, error: null })),
    send: vi.fn(async () => ({ leadId: LEAD_ID, error: null })),
    discard: vi.fn(async () => ({ error: null })),
    duplicates: vi.fn(async () => ({ lastLeadAt: null, waiting: 0, error: null })),
    ...overrides,
  };
}

describe("UT-lead-inbox-schemas: what the Add lead drawer sends (ADR-229)", () => {
  it("cleans a typed lead: trimmed texts, the phone as digits with +91, empty texts as null", () => {
    const parsed = saveInboxLeadSchema.parse(TYPED);
    expect(parsed).toMatchObject({
      projectId: PROJECT_ID,
      kind: "enquiry",
      visitDate: null,
      name: "Ravi Kumar",
      phone: "919876543210",
      email: "ravi@example.test",
      message: null,
      source: "meta_ad",
      campaign: "Dec campaign",
    });
  });

  it("accepts a lead with no project yet, and keeps a visit date only for a site visit", () => {
    expect(saveInboxLeadSchema.parse({ ...TYPED, projectId: "" }).projectId).toBeNull();
    expect(saveInboxLeadSchema.parse({ ...TYPED, visitDate: "2026-12-20" }).visitDate).toBeNull();
    expect(
      saveInboxLeadSchema.parse({ ...TYPED, kind: "site_visit", visitDate: "2026-12-20" })
        .visitDate,
    ).toBe("2026-12-20");
  });

  it("refuses a short name, a phone that is not an Indian mobile, a bad email and an unknown source", () => {
    const problems = (input: Record<string, unknown>) =>
      saveInboxLeadSchema
        .safeParse({ ...TYPED, ...input })
        .error?.issues.map((issue) => [issue.path.join("."), issue.message]);
    expect(problems({ name: " R " })).toEqual([["name", "validation.nameTooShort"]]);
    expect(problems({ phone: "12345" })).toEqual([["phone", "validation.phoneInvalid"]]);
    expect(problems({ email: "not-an-email" })).toEqual([["email", "validation.emailInvalid"]]);
    expect(problems({ source: "email" })).toEqual([["source", "validation.invalid"]]);
    expect(problems({ kind: "referral" })).toEqual([["kind", "validation.invalid"]]);
    expect(problems({ campaign: "c".repeat(121) })).toEqual([["campaign", "validation.tooLong"]]);
    expect(problems({ idempotencyKey: undefined })).toEqual([
      ["idempotencyKey", "validation.invalid"],
    ]);
  });

  it("reads the other inputs: a discard needs one of the five reasons, the inbox tab defaults to Waiting", () => {
    expect(discardInboxLeadSchema.safeParse({ id: INBOX_ID, reason: "spam" }).success).toBe(true);
    expect(discardInboxLeadSchema.safeParse({ id: INBOX_ID, reason: "boring" }).success).toBe(
      false,
    );
    expect(inboxFilterSchema.parse({}).state).toBe("waiting");
    expect(inboxFilterSchema.parse({ state: "sent" }).state).toBe("sent");
    expect(inboxFilterSchema.parse({ state: "nonsense" }).state).toBe("waiting");
    expect(inboxDuplicatesSchema.parse({ projectId: PROJECT_ID, phone: "98765 43210" }).phone).toBe(
      "919876543210",
    );
  });
});

describe("UT-lead-inbox-service: save, send, discard and the duplicate warning (ADR-229)", () => {
  it("saves and answers the inbox id", async () => {
    const store = fakeStore();
    await expect(saveInboxLead(store, saveInboxLeadSchema.parse(TYPED))).resolves.toEqual({
      inboxId: INBOX_ID,
    });
  });

  it("sends, hands the new project lead's id over once, and answers both ids", async () => {
    const store = fakeStore();
    const onSent = vi.fn();
    await expect(sendInboxLead(store, { id: INBOX_ID }, onSent)).resolves.toEqual({
      inboxId: INBOX_ID,
      leadId: LEAD_ID,
    });
    expect(onSent).toHaveBeenCalledExactlyOnceWith(LEAD_ID);
  });

  it("never hands a mail over when the send is refused", async () => {
    const store = fakeStore({
      send: vi.fn(async () => ({
        leadId: null,
        error: { code: "23505", message: "lead_inbox.already_sent" },
      })),
    });
    const onSent = vi.fn();
    await expect(sendInboxLead(store, { id: INBOX_ID }, onSent)).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(onSent).not.toHaveBeenCalled();
  });

  it("discards and reads the duplicates", async () => {
    const store = fakeStore({
      duplicates: vi.fn(async () => ({
        lastLeadAt: "2026-11-28T10:00:00Z",
        waiting: 1,
        error: null,
      })),
    });
    await expect(discardInboxLead(store, { id: INBOX_ID, reason: "spam" })).resolves.toEqual({
      inboxId: INBOX_ID,
    });
    await expect(
      checkInboxDuplicates(store, { projectId: PROJECT_ID, phone: "919876543210" }),
    ).resolves.toEqual({ lastLeadAt: "2026-11-28T10:00:00Z", waiting: 1 });
  });

  it("turns the database's refusals into action errors with the field they are about", () => {
    expect(mapInboxError({ code: "22023", message: "lead_inbox.phone" })).toMatchObject({
      code: "VALIDATION",
      fieldErrors: { phone: [{ key: "validation.phoneInvalid" }] },
    });
    expect(mapInboxError({ code: "P0001", message: "lead_inbox.no_project" })).toMatchObject({
      code: "VALIDATION",
      fieldErrors: { projectId: [{ key: "validation.required" }] },
    });
    expect(mapInboxError({ code: "22023", message: "lead_inbox.visit_date" })).toMatchObject({
      fieldErrors: { visitDate: [{ key: "validation.visitDateRange" }] },
    });
    expect(mapInboxError({ code: "P0001", message: "lead_inbox.not_waiting" }).code).toBe(
      "CONFLICT",
    );
    expect(mapInboxError({ code: "P0002", message: "lead_inbox.not_found" }).code).toBe(
      "NOT_FOUND",
    );
    expect(mapInboxError({ code: "42501", message: "lead_inbox.not_admin" }).code).toBe(
      "FORBIDDEN",
    );
    expect(mapInboxError({ code: "42501" }).code).toBe("FORBIDDEN");
    expect(mapInboxError({ code: "XX000", message: "something else" }).code).toBe("INTERNAL");
  });
});

const INBOX_ROW: InboxDbRow = {
  id: INBOX_ID,
  origin: "manual",
  source: "phone_call",
  campaign: null,
  platform_form_id: null,
  project_id: PROJECT_ID,
  kind: "site_visit",
  visit_date: "2026-12-20",
  name: "Meena",
  phone: "919800000002",
  email: null,
  message: "Sunday",
  state: "waiting",
  discard_reason: null,
  created_at: "2026-12-01T08:00:00Z",
  sent_at: null,
  projects: { name: "Kadal Vista", builders: { name: "Kadal Homes" } },
};

const LEAD_ROW: LeadDbRow = {
  id: LEAD_ID,
  project_id: PROJECT_ID,
  kind: "enquiry",
  name: "Ravi",
  phone: "919876543210",
  email: null,
  message: null,
  visit_date: null,
  status: "new",
  created_at: "2026-12-01T08:00:00Z",
  projects: { name: "Kadal Vista" },
};

describe("UT-lead-inbox-view: the inbox rows and the admin's source of a lead (ADR-229)", () => {
  it("reads an inbox row as a view and leaves out one it does not know", () => {
    const { leads, skipped } = toInboxViews([
      INBOX_ROW,
      { ...INBOX_ROW, id: "odd", state: "lost" },
    ]);
    expect(skipped).toBe(1);
    expect(leads).toEqual([
      {
        id: INBOX_ID,
        origin: "manual",
        source: "phone_call",
        campaign: null,
        formId: null,
        projectId: PROJECT_ID,
        projectName: "Kadal Vista",
        builderName: "Kadal Homes",
        kind: "site_visit",
        visitDate: "2026-12-20",
        name: "Meena",
        phone: "919800000002",
        email: null,
        message: "Sunday",
        state: "waiting",
        discardReason: null,
        createdAt: "2026-12-01T08:00:00Z",
        sentAt: null,
      },
    ]);
  });

  it("gives the admin's list a source: the inbox's for a sent lead, website for any other", () => {
    const [sent, website] = toLeadViews([
      { ...LEAD_ROW, lead_inbox: [{ source: "meta_ad", campaign: "Dec" }] },
      { ...LEAD_ROW, id: "web", lead_inbox: [] },
    ]).leads;
    expect(sent).toMatchObject({ source: "meta_ad", campaign: "Dec" });
    expect(website).toMatchObject({ source: "website", campaign: null });
  });

  it("says nothing about the source when it was not read (the builder's list)", () => {
    const [lead] = toLeadViews([LEAD_ROW]).leads;
    expect(lead).not.toHaveProperty("source");
    expect(lead).not.toHaveProperty("campaign");
  });
});
