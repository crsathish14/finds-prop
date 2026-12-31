// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import { ActionError } from "@/server/actions/normalise-error";

// UT-project-contact-gate: Call, WhatsApp and Brochure are for a visitor signed in with a phone. A guest's page holds
// no number and no brochure address, only buttons that open the phone sign-in in a modal.
const verifiedPhoneDigits = vi.hoisted(() => vi.fn());
vi.mock("../service", () => ({ verifiedPhoneDigits }));
vi.mock("../actions", () => ({ submitProjectLead: vi.fn(), trackProjectEvent: vi.fn() }));
vi.mock("@/features/forms", () => ({ getProjectForm: vi.fn(), submitProjectForm: vi.fn() }));
vi.mock("../sent-lead", () => ({ hasSentProjectLead: vi.fn() }));
vi.mock("@/server/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
}));
vi.mock("@/features/auth", async () => {
  const { InlinePhoneSignIn } = await import("@/features/auth/inline-phone-sign-in.client");
  return { InlinePhoneSignIn };
});
vi.mock("@/features/auth/actions", () => ({
  sendPhoneCode: vi.fn(),
  verifyPhoneCode: vi.fn(),
  saveProfileName: vi.fn(),
  addEmail: vi.fn(),
  resendEmailLink: vi.fn(),
}));
vi.mock("@/features/auth/human-check.client", () => ({ HumanCheck: () => null }));

const { ProjectContactSlot, ProjectMobileBarSlot } = await import("../contact-slot");

const words = en.projects.page;
const contact = { call: "tel:+914412345678", whatsapp: "https://wa.me/914412345678" };
const BROCHURE = "https://files.example/a/brochure.pdf";

async function show(element: Promise<ReactNode>) {
  const view = render(
    <NextIntlClientProvider locale="en" messages={en}>
      {await element}
    </NextIntlClientProvider>,
  );
  return view;
}

beforeEach(() => vi.clearAllMocks());

describe("ProjectContactSlot", () => {
  it("gives a signed-in visitor the real links", async () => {
    verifiedPhoneDigits.mockResolvedValue("919876543210");
    await show(ProjectContactSlot({ contact, brochureSource: BROCHURE, siteKey: undefined }));
    expect(screen.getByRole("link", { name: words.actions.call })).toHaveAttribute(
      "href",
      contact.call,
    );
    expect(screen.getByRole("link", { name: new RegExp(words.actions.brochure) })).toHaveAttribute(
      "href",
      BROCHURE,
    );
  });

  it("gives a guest buttons with no number and no brochure address in the markup", async () => {
    verifiedPhoneDigits.mockRejectedValue(new ActionError("FORBIDDEN", "no phone"));
    const { container } = await show(
      ProjectContactSlot({ contact, brochureSource: BROCHURE, siteKey: undefined }),
    );
    expect(screen.getByRole("button", { name: words.actions.call })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: words.actions.whatsapp })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: words.actions.brochure })).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.innerHTML).not.toContain("4412345678");
    expect(container.innerHTML).not.toContain("brochure.pdf");
  });

  it("opens the phone sign-in in a modal when a guest presses Call, and says what for", async () => {
    verifiedPhoneDigits.mockRejectedValue(new ActionError("FORBIDDEN", "no phone"));
    await show(ProjectContactSlot({ contact, brochureSource: BROCHURE, siteKey: undefined }));
    await userEvent.click(screen.getByRole("button", { name: words.actions.call }));
    const dialog = await screen.findByRole("dialog", { name: words.contactGate.title });
    expect(dialog).toHaveTextContent(words.contactGate.contactBody);
    expect(screen.getByLabelText(new RegExp(en.auth.phone.label))).toBeInTheDocument();
  });

  it("opens the same modal for the Brochure, with the brochure's words", async () => {
    verifiedPhoneDigits.mockRejectedValue(new ActionError("FORBIDDEN", "no phone"));
    await show(ProjectContactSlot({ contact, brochureSource: BROCHURE, siteKey: undefined }));
    await userEvent.click(screen.getByRole("button", { name: words.actions.brochure }));
    expect(await screen.findByRole("dialog", { name: words.contactGate.title })).toHaveTextContent(
      words.contactGate.brochureBody,
    );
  });

  it("draws nothing when the project has neither a number nor a brochure", async () => {
    verifiedPhoneDigits.mockRejectedValue(new ActionError("FORBIDDEN", "no phone"));
    const { container } = await show(
      ProjectContactSlot({
        contact: { call: null, whatsapp: null },
        brochureSource: null,
        siteKey: undefined,
      }),
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("ProjectMobileBarSlot", () => {
  it("gives a guest Enquire as a button that opens the same sign-in modal, each time it is pressed", async () => {
    verifiedPhoneDigits.mockRejectedValue(new ActionError("FORBIDDEN", "no phone"));
    await show(ProjectMobileBarSlot({ contact, siteKey: undefined }));
    expect(screen.queryByRole("link", { name: words.bar.enquire })).toBeNull();
    for (let press = 0; press < 2; press += 1) {
      await userEvent.click(screen.getByRole("button", { name: words.bar.enquire }));
      expect(
        await screen.findByRole("dialog", { name: words.contactGate.title }),
      ).toHaveTextContent(words.contactGate.enquiryBody);
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    }
  });

  it("gives a guest round buttons that open the sign-in", async () => {
    verifiedPhoneDigits.mockRejectedValue(new ActionError("FORBIDDEN", "no phone"));
    const { container } = await show(ProjectMobileBarSlot({ contact, siteKey: undefined }));
    expect(container.innerHTML).not.toContain("4412345678");
    await userEvent.click(screen.getByRole("button", { name: words.actions.call }));
    expect(
      await screen.findByRole("dialog", { name: words.contactGate.title }),
    ).toBeInTheDocument();
  });

  it("scrolls a signed-in visitor to the enquiry card on every press of Enquire", async () => {
    verifiedPhoneDigits.mockResolvedValue("919876543210");
    const scrollIntoView = vi.fn();
    const card = document.createElement("div");
    card.id = "enquiry";
    card.scrollIntoView = scrollIntoView;
    document.body.append(card);
    await show(ProjectMobileBarSlot({ contact, siteKey: undefined }));
    const enquire = screen.getByRole("link", { name: words.bar.enquire });
    expect(enquire).toHaveAttribute("href", "#enquiry");
    await userEvent.click(enquire);
    await userEvent.click(enquire);
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
    card.remove();
  });

  it("gives a signed-in visitor the real Call link", async () => {
    verifiedPhoneDigits.mockResolvedValue("919876543210");
    await show(ProjectMobileBarSlot({ contact, siteKey: undefined }));
    expect(screen.getByRole("link", { name: words.actions.call })).toHaveAttribute(
      "href",
      contact.call,
    );
  });
});
