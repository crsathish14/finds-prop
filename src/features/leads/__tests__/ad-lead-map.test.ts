import { describe, expect, it } from "vitest";
import {
  adLeadFields,
  adLeadPhone,
  metaLeadToAdLead,
  parseGoogleLead,
  parseMetaNotices,
  questionLabel,
} from "../ad-lead-map";

const googleBody = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    lead_id: "TeSter-123-ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    api_version: "1.0",
    form_id: 40000000001,
    campaign_id: 12345678901,
    google_key: "test-key-not-real-0123",
    is_test: false,
    gcl_id: "test-gclid",
    adgroup_id: 20000000002,
    creative_id: 30000000003,
    lead_submit_time: "2026-12-01T12:30:00Z",
    something_new: { nested: true },
    user_column_data: [
      { column_id: "FULL_NAME", string_value: " Ravi Kumar ", column_name: "Full Name" },
      { column_id: "PHONE_NUMBER", string_value: "+919876543210" },
      { column_id: "EMAIL", string_value: "ravi@example.com" },
      { column_id: "CITY", string_value: "Chennai" },
      { column_id: "custom_question", column_name: "Budget?", string_value: "80 lakh" },
      { column_id: "PHONE_NUMBER_VERIFIED", string_value: "true" },
    ],
    ...overrides,
  });

describe("UT-ad-lead-map: ad form answers become an inbox lead (ADR-229)", () => {
  it.each([
    ["+91 98765 43210", "919876543210"],
    ["919876543210", "919876543210"],
    ["09876543210", "919876543210"],
    ["9876543210", "919876543210"],
    ["+44 7700 900123", null],
    ["12345", null],
    ["", null],
    [null, null],
  ])("reads the phone %s as %s", (raw, expected) => {
    expect(adLeadPhone(raw)).toBe(expected);
  });

  it("labels a question that has no label of its own", () => {
    expect(questionLabel("PREFERRED_BUDGET")).toBe("Preferred budget");
    expect(questionLabel("")).toBe("Answer");
  });

  it("joins a first and last name when there is no full name, and keeps the rest as the message", () => {
    expect(
      adLeadFields([
        { role: "first_name", label: "First", value: "Meena" },
        { role: "last_name", label: "Last", value: " S " },
        { role: "phone", label: "Phone", value: "98765 43210" },
        { role: null, label: "Possession", value: "Ready" },
        { role: null, label: "Empty", value: "  " },
        { role: "skip", label: "Verified", value: "true" },
      ]),
    ).toEqual({
      name: "Meena S",
      phone: "919876543210",
      email: null,
      message: "Possession: Ready",
    });
  });

  it("cuts a long message to 1000 characters", () => {
    const fields = adLeadFields([{ role: null, label: "Note", value: "x".repeat(2000) }]);
    expect(fields.message).toHaveLength(1000);
  });
});

describe("UT-google-lead-parse: the Google webhook body (ADR-229)", () => {
  it("maps the answers, keeps the 8-byte ids exact and drops unknown fields", () => {
    const raw = googleBody().replace('"form_id":40000000001', '"form_id":9007199254740993');
    expect(parseGoogleLead(raw)).toEqual({
      ok: true,
      key: "test-key-not-real-0123",
      lead: {
        platform: "google",
        leadId: "TeSter-123-ABCDEFGHIJKLMNOPQRSTUVWXYZ",
        formId: "9007199254740993",
        campaign: "12345678901",
        name: "Ravi Kumar",
        phone: "919876543210",
        email: "ravi@example.com",
        message: "City: Chennai\nBudget?: 80 lakh",
        isTest: false,
      },
    });
  });

  it("treats is_test true as a test lead, and a missing is_test as a real one", () => {
    const test = parseGoogleLead(googleBody({ is_test: true }));
    const missing = parseGoogleLead(googleBody({ is_test: undefined }));
    expect(test.ok && test.lead.isTest).toBe(true);
    expect(missing.ok && missing.lead.isTest).toBe(false);
  });

  it("uses the work phone and email only when there is no personal one", () => {
    const parsed = parseGoogleLead(
      googleBody({
        user_column_data: [
          { column_id: "WORK_PHONE", string_value: "9876500000" },
          { column_id: "WORK_EMAIL", string_value: "work@example.com" },
        ],
      }),
    );
    expect(parsed.ok && [parsed.lead.phone, parsed.lead.email, parsed.lead.name]).toEqual([
      "919876500000",
      "work@example.com",
      null,
    ]);
  });

  it("leaves out a phone that is not an Indian mobile instead of refusing the lead", () => {
    const parsed = parseGoogleLead(
      googleBody({
        user_column_data: [{ column_id: "PHONE_NUMBER", string_value: "+447700900123" }],
      }),
    );
    expect(parsed.ok && parsed.lead.phone).toBeNull();
  });

  it.each([
    ["not JSON", "{lead_id"],
    ["no lead id", JSON.stringify({ google_key: "k" })],
    ["an empty lead id", JSON.stringify({ lead_id: " " })],
    ["answers that are not a list", JSON.stringify({ lead_id: "x", user_column_data: "x" })],
  ])("refuses %s", (_label, body) => {
    expect(parseGoogleLead(body)).toEqual({ ok: false });
  });
});

describe("UT-meta-lead-map: Meta notices and leads (ADR-229)", () => {
  it("finds the leadgen changes and keeps the long ids exact", () => {
    const raw =
      '{"object":"page","entry":[{"id":1,"time":2,"changes":[' +
      '{"field":"leadgen","value":{"leadgen_id":123456789012345678,"form_id":987654321098765,"page_id":1}},' +
      '{"field":"feed","value":{"post_id":"x"}}]}]}';
    expect(parseMetaNotices(raw)).toEqual([
      { leadId: "123456789012345678", formId: "987654321098765", adId: null },
    ]);
  });

  it("ignores other objects and refuses an unreadable body", () => {
    expect(parseMetaNotices('{"object":"instagram","entry":[]}')).toEqual([]);
    expect(parseMetaNotices("{oops")).toBeNull();
  });

  const lead = {
    id: "1",
    adId: null,
    formId: "9",
    campaignName: null,
    isOrganic: null,
    fields: [
      { name: "first_name", values: ["Meena"] },
      { name: "last_name", values: ["S"] },
      { name: "phone_number", values: ["98765 43210"] },
      { name: "preferred_area", values: ["Adyar", "Besant Nagar"] },
    ],
  };

  it("maps the answers and treats a lead with no ad as Meta's test lead", () => {
    expect(metaLeadToAdLead(lead, { leadId: "1", formId: null, adId: null })).toEqual({
      platform: "meta",
      leadId: "1",
      formId: "9",
      campaign: null,
      name: "Meena S",
      phone: "919876543210",
      email: null,
      message: "Preferred area: Adyar, Besant Nagar",
      isTest: true,
    });
  });

  it("keeps a lead with an ad, or an organic one, as a real lead", () => {
    expect(metaLeadToAdLead(lead, { leadId: "1", formId: "9", adId: "5" }).isTest).toBe(false);
    expect(
      metaLeadToAdLead({ ...lead, isOrganic: true }, { leadId: "1", formId: "9", adId: null })
        .isTest,
    ).toBe(false);
  });
});
