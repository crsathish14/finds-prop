import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionView } from "@/server/actions/define-action";
import { createLogger } from "@/server/logger";

/*
 * UT-meta-capi-wiring (ADR-245): the three actions that confirm an enquiry or a site visit hand Meta's Conversions API
 * the same event the browser sends, with the form's key and the form's cookie answer, and only after the write. The
 * action pipeline is replaced by its config, so each handler runs on its own with its stores mocked.
 */
const capi = vi.hoisted(() => ({
  sendMetaConversion: vi.fn<(request: Record<string, unknown>) => Promise<void>>(
    async () => undefined,
  ),
}));
vi.mock("@/server/meta-capi", () => capi);
vi.mock("@/server/actions/define-action", () => ({ defineAction: (config: unknown) => config }));
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/features/enquiry-mail", () => ({ notifyEnquiryMail: vi.fn() }));

const writes = vi.hoisted(() => ({
  submitEnquiry: vi.fn(async () => ({ enquiryId: "enquiry-1" })),
  submitLead: vi.fn(async () => ({ leadId: "lead-1" })),
}));
vi.mock("@/features/enquiries/enquiry-service", () => ({ submitEnquiry: writes.submitEnquiry }));
vi.mock("@/features/enquiries/service", () => ({
  createEnquiryWriteStore: vi.fn(),
  createEnquiryMailFinder: vi.fn(),
}));
vi.mock("@/features/enquiries/status-service", () => ({ moveEnquiry: vi.fn() }));
vi.mock("@/features/enquiries/status-store", () => ({ createEnquiryStatusStore: vi.fn() }));
vi.mock("@/features/projects/lead-service", () => ({
  submitLead: writes.submitLead,
  recordProjectEvent: vi.fn(),
}));
vi.mock("@/features/projects/service", () => ({
  createLeadMailFinder: vi.fn(),
  createProjectWriteStore: vi.fn(),
  currentVisitor: vi.fn(async () => "b".repeat(40)),
  verifiedPhoneDigits: vi.fn(async () => "919840012345"),
}));

const chat = vi.hoisted(() => ({
  kind: "site_visit" as "enquiry" | "project_enquiry" | "site_visit",
  refused: false,
}));
vi.mock("@/features/ai-chat/chat-cards", () => ({ readChatCards: vi.fn() }));
vi.mock("@/features/ai-chat/confirm/send", () => ({
  realSendDeps: {},
  sendConfirmedProposal: async (parameters: {
    onSent?: (kind: typeof chat.kind) => Promise<void>;
  }) => {
    if (chat.refused) throw new Error("refused");
    await parameters.onSent?.(chat.kind);
    return { received: true };
  },
}));

type Handler = (context: {
  input: Record<string, unknown>;
  session: SessionView | null;
  requestId: string;
  log: ReturnType<typeof createLogger>;
}) => Promise<unknown>;
const handlerOf = (action: unknown) => (action as { handler: Handler }).handler;

const { sendEnquiry } = await import("@/features/enquiries/actions");
const { submitProjectLead } = await import("@/features/projects/actions");
const { confirmChatProposal } = await import("@/features/ai-chat/actions");

const KEY = "00000000-0000-4000-8000-000000000001";
const CUSTOMER: SessionView = {
  userId: "user-1",
  roles: ["customer"],
  phoneVerified: true,
  builderId: null,
};
const context = (input: Record<string, unknown>) => ({
  input,
  session: CUSTOMER,
  requestId: "req-1",
  log: createLogger({}, { write: () => undefined }),
});

beforeEach(() => {
  vi.clearAllMocks();
  chat.kind = "site_visit";
  chat.refused = false;
});

describe("UT-meta-capi-wiring: the actions that confirm a send (ADR-245)", () => {
  it("the home enquiry hands over a Lead with the home's short id, the key and the cookie answer", async () => {
    await handlerOf(sendEnquiry)(
      context({
        shortId: "k3x9a2bd",
        name: "Priya Raman",
        phone: "919840012345",
        email: "priya@example.test",
        message: "Is it still free?",
        idempotencyKey: KEY,
        adsConsent: true,
      }),
    );
    expect(capi.sendMetaConversion).toHaveBeenCalledExactlyOnceWith({
      consent: true,
      eventName: "Lead",
      eventId: KEY,
      contentType: "property",
      contentId: "k3x9a2bd",
      requestId: "req-1",
      route: "sendEnquiry",
    });
    const text = JSON.stringify(capi.sendMetaConversion.mock.calls);
    for (const personal of ["Priya", "919840012345", "priya@example.test", "still free"]) {
      expect(text).not.toContain(personal);
    }
  });

  it("passes a missing cookie answer on as it is (the gate then sends nothing)", async () => {
    await handlerOf(sendEnquiry)(
      context({
        shortId: "k3x9a2bd",
        name: "Priya Raman",
        phone: "919840012345",
        idempotencyKey: KEY,
      }),
    );
    expect(capi.sendMetaConversion.mock.calls[0]?.[0]).toMatchObject({ consent: undefined });
  });

  it("hands over nothing when the write fails", async () => {
    writes.submitEnquiry.mockRejectedValueOnce(new Error("database down"));
    await expect(
      handlerOf(sendEnquiry)(
        context({
          shortId: "k3x9a2bd",
          name: "Priya",
          phone: "9198",
          idempotencyKey: KEY,
          adsConsent: true,
        }),
      ),
    ).rejects.toThrow();
    expect(capi.sendMetaConversion).not.toHaveBeenCalled();
  });

  it("the project form hands over a Lead or a Schedule with the project's slug", async () => {
    await handlerOf(submitProjectLead)(
      context({
        slug: "kadal-vista",
        kind: "enquiry",
        name: "Priya Raman",
        idempotencyKey: KEY,
        adsConsent: true,
      }),
    );
    await handlerOf(submitProjectLead)(
      context({
        slug: "kadal-vista",
        kind: "site_visit",
        name: "Priya Raman",
        visitDate: "2026-12-20",
        idempotencyKey: KEY,
        adsConsent: false,
      }),
    );
    expect(capi.sendMetaConversion.mock.calls.map((call) => call[0])).toEqual([
      expect.objectContaining({
        eventName: "Lead",
        contentType: "project",
        contentId: "kadal-vista",
        consent: true,
      }),
      expect.objectContaining({
        eventName: "Schedule",
        contentType: "project",
        contentId: "kadal-vista",
        consent: false,
      }),
    ]);
  });

  it.each([
    ["site_visit", "Schedule", "project"],
    ["project_enquiry", "Lead", "project"],
    ["enquiry", "Lead", "property"],
  ] as const)(
    "the chat's %s hands over a %s about a %s, keyed by the card's key",
    async (kind, eventName, contentType) => {
      chat.kind = kind;
      await handlerOf(confirmChatProposal)(
        context({ proposal: "body.signature", idempotencyKey: KEY, adsConsent: true }),
      );
      expect(capi.sendMetaConversion).toHaveBeenCalledExactlyOnceWith({
        consent: true,
        eventName,
        eventId: KEY,
        contentType,
        requestId: "req-1",
        route: "confirmChatProposal",
      });
    },
  );

  it("the chat hands over nothing when the send was refused", async () => {
    chat.refused = true;
    await expect(
      handlerOf(confirmChatProposal)(
        context({ proposal: "x", idempotencyKey: KEY, adsConsent: true }),
      ),
    ).rejects.toThrow();
    expect(capi.sendMetaConversion).not.toHaveBeenCalled();
  });
});
