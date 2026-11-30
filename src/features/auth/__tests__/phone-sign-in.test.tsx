// @vitest-environment jsdom
import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect, useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";
import type { ActionResult } from "@/types/action";
import { renderWithMessages } from "../../../../tests/render-intl";
import { saveProfileName, sendPhoneCode, verifyPhoneCode } from "../actions";
import { goTo } from "../navigate";
import { PhoneSignInScreen } from "../phone-sign-in-screen";

// The action reaches the server and the widget reaches Cloudflare; the tests stand in for both.
vi.mock("../navigate", () => ({ goTo: vi.fn() }));
vi.mock("../actions", () => ({
  sendPhoneCode: vi.fn(),
  verifyPhoneCode: vi.fn(),
  saveProfileName: vi.fn(),
  addEmail: vi.fn(),
  resendEmailLink: vi.fn(),
}));
const check = vi.hoisted(() => ({
  status: "verified" as "checking" | "verified" | "failed",
  token: "token-1" as string | null,
  mounts: 0,
}));
vi.mock("../human-check.client", async () => {
  const { useEffect } = await import("react");
  return {
    HumanCheck: ({
      onChange,
      onRetry,
    }: {
      onChange: (status: string, token: string | null) => void;
      onRetry: () => void;
    }) => {
      useEffect(() => {
        check.mounts += 1;
        onChange(check.status, check.status === "verified" ? check.token : null);
      }, [onChange]);
      return (
        <button type="button" onClick={onRetry}>
          retry the check
        </button>
      );
    },
  };
});

const words = en.auth.phone;
const codeWords = en.auth.code;
const send = vi.mocked(sendPhoneCode);
const sendButton = () => screen.getByRole("button", { name: new RegExp(`^${words.send}$`) });
const field = () => screen.getByLabelText(words.label);

function answer(result: ActionResult<{ resendAfter: number }>) {
  send.mockResolvedValueOnce(result);
}

function renderScreen(
  gate = false,
  alreadySignedIn = false,
  expiredGate = false,
  emailStep = true,
) {
  return renderWithMessages(
    <PhoneSignInScreen
      siteKey="site-key"
      gate={gate}
      expiredGate={expiredGate}
      redirectTo="/dashboard"
      alreadySignedIn={alreadySignedIn}
      emailStep={emailStep}
    />,
  );
}

/**
 * The page as Next.js re-renders it after a Server Action sets the session cookie: the same screen,
 * now handed alreadySignedIn = true by the server, in the middle of the flow. The first render is the
 * visitor arriving signed out. `refresh` stands for the server's re-render.
 */
let refresh: () => void = () => undefined;
function RefreshingScreen() {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    refresh = () => setSignedIn(true);
  }, []);
  return (
    <PhoneSignInScreen
      siteKey="site-key"
      gate={false}
      redirectTo="/dashboard"
      alreadySignedIn={signedIn}
    />
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  check.status = "verified";
  check.token = "token-1";
  check.mounts = 0;
});

describe("phone sign-in: the default state (ADD-01)", () => {
  it("shows the title, the number field with its hint, and a Send code button", () => {
    renderScreen();
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeInTheDocument();
    expect(screen.getByText(words.lead)).toBeInTheDocument();
    expect(field()).toHaveAttribute("type", "tel");
    expect(field()).toHaveAttribute("autocomplete", "tel-national");
    expect(screen.getByText(words.hint)).toBeInTheDocument();
    expect(sendButton()).toBeEnabled();
  });

  it("has no Google and no password option for customers", () => {
    renderScreen();
    expect(screen.queryByText(/google/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/password/i)).not.toBeInTheDocument();
  });

  it("links the terms, the privacy policy, the builder sign-in and the home page", () => {
    renderScreen();
    expect(screen.getByRole("link", { name: words.termsLink })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: words.privacyLink })).toHaveAttribute(
      "href",
      "/privacy",
    );
    expect(screen.getByRole("link", { name: words.builderLink })).toHaveAttribute(
      "href",
      "/builder/login",
    );
    expect(screen.getByRole("link", { name: words.backLink })).toHaveAttribute("href", "/");
  });

  it("shows the benefits beside the card", () => {
    renderScreen();
    for (const text of [
      words.benefitShortlist,
      words.benefitCompare,
      words.benefitEnquire,
      words.benefitPost,
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it("does not show the sign-in-required message unless the visitor was sent here", () => {
    renderScreen();
    expect(screen.queryByText(words.gateTitle)).not.toBeInTheDocument();
  });
});

describe("phone sign-in: the gate state", () => {
  it("says why the visitor is here and where they will go back to", () => {
    renderScreen(true);
    expect(screen.getByText(words.gateTitle)).toBeInTheDocument();
    expect(screen.getByText(words.gateBody)).toBeInTheDocument();
  });
});

describe("phone sign-in: the session-ended state (S5-T07)", () => {
  it("says the session ended, that the visitor goes back to where they were, and that what they typed is kept", () => {
    renderScreen(false, false, true);
    expect(screen.getByText(words.expiredGateTitle)).toBeInTheDocument();
    expect(screen.getByText(words.expiredGateBody)).toBeInTheDocument();
    expect(screen.queryByText(words.gateTitle)).not.toBeInTheDocument();
  });

  it("does not show it unless the visitor was sent here because the session ended", () => {
    renderScreen();
    expect(screen.queryByText(words.expiredGateTitle)).not.toBeInTheDocument();
  });
});

describe("phone sign-in: the human check", () => {
  it("keeps Send code off while the check is running", () => {
    check.status = "checking";
    renderScreen();
    expect(sendButton()).toBeDisabled();
    expect(screen.queryByText(words.captchaFailedTitle)).not.toBeInTheDocument();
  });

  it("says so, and keeps Send code off, when the check failed", () => {
    check.status = "failed";
    renderScreen();
    expect(screen.getByText(words.captchaFailedTitle)).toBeInTheDocument();
    expect(screen.getByText(words.captchaFailedBody)).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
  });

  it("starts a new check when the visitor asks for one", async () => {
    renderScreen();
    const before = check.mounts;
    await userEvent.click(screen.getByRole("button", { name: "retry the check" }));
    await waitFor(() => expect(check.mounts).toBe(before + 1));
  });
});

describe("phone sign-in: the number", () => {
  it("shows the invalid-number message for a number that is too short, and asks nothing of the server", async () => {
    renderScreen();
    await userEvent.type(field(), "98765 4321");
    await userEvent.click(sendButton());
    expect(screen.getByText(en.validation.phoneInvalid)).toBeInTheDocument();
    expect(field()).toHaveAttribute("aria-invalid", "true");
    expect(send).not.toHaveBeenCalled();
  });

  it("clears the message as soon as the visitor edits the number", async () => {
    renderScreen();
    await userEvent.type(field(), "123");
    await userEvent.click(sendButton());
    await userEvent.type(field(), "4");
    expect(screen.queryByText(en.validation.phoneInvalid)).not.toBeInTheDocument();
  });

  it("shows the other country's code and the +91-only message for a foreign number", async () => {
    renderScreen();
    await userEvent.type(field(), "+44 7700 900123");
    await userEvent.click(sendButton());
    expect(screen.getByText(en.validation.phoneUnsupported)).toBeInTheDocument();
    expect(screen.getByText("+44")).toBeInTheDocument();
    expect(send).not.toHaveBeenCalled();
  });
});

describe("phone sign-in: a new account", () => {
  it("asks for the visitor's name after the code is checked, on a card with no side panel", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    expect(
      await screen.findByRole("heading", { level: 1, name: en.auth.name.title }),
    ).toBeInTheDocument();
    expect(screen.queryByText(codeWords.benefitPrivate)).not.toBeInTheDocument();
    expect(screen.queryByText(words.benefitShortlist)).not.toBeInTheDocument();
  });
});

describe("phone sign-in: a visitor who arrives already signed in (BR-06)", () => {
  it("is sent on to where they were headed, and never shown the form", async () => {
    renderScreen(false, true);
    await waitFor(() => expect(vi.mocked(goTo)).toHaveBeenCalledWith("/dashboard"));
    expect(vi.mocked(goTo)).toHaveBeenCalledOnce();
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(words.label)).not.toBeInTheDocument();
  });

  it("does not send a signed-out visitor anywhere", () => {
    renderScreen(false, false);
    expect(vi.mocked(goTo)).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeInTheDocument();
  });
});

describe("phone sign-in: the page re-renders signed in in the middle of the flow", () => {
  // Signing in sets a cookie, and Next.js then re-renders the page on the server with the visitor
  // signed in. The first live test showed the visitor thrown out to the dashboard before the name step.
  it("keeps the visitor on the code step when the re-render arrives there", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    renderWithMessages(<RefreshingScreen />);
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await screen.findByLabelText(codeWords.label);
    act(() => refresh());
    expect(screen.getByLabelText(codeWords.label)).toBeInTheDocument();
    expect(vi.mocked(goTo)).not.toHaveBeenCalled();
  });

  it("keeps a new account on the name step, then the email step, when the re-render arrives", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    vi.mocked(saveProfileName).mockResolvedValueOnce({ ok: true, data: { name: "Priya Raman" } });
    renderWithMessages(<RefreshingScreen />);
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    act(() => refresh()); // the cookie has just been set
    expect(
      await screen.findByRole("heading", { level: 1, name: en.auth.name.title }),
    ).toBeInTheDocument();
    expect(vi.mocked(goTo)).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText(new RegExp(en.auth.name.label)), "Priya Raman");
    await userEvent.click(screen.getByRole("button", { name: en.auth.name.save }));
    expect(
      await screen.findByRole("heading", { level: 1, name: en.auth.email.title }),
    ).toBeInTheDocument();
    expect(vi.mocked(goTo)).not.toHaveBeenCalled();
  });

  it("lets a returning visitor see Number verified, and go on only when it says so", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: false },
    });
    renderWithMessages(<RefreshingScreen />);
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    act(() => refresh());
    expect(await screen.findByText(codeWords.successTitle)).toBeInTheDocument();
    expect(vi.mocked(goTo)).not.toHaveBeenCalled();
  });
});

describe("phone sign-in: a new account's next steps", () => {
  it("goes on from the name to the email step, with its own panel beside the card", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    vi.mocked(saveProfileName).mockResolvedValueOnce({ ok: true, data: { name: "Priya Raman" } });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    await userEvent.type(
      await screen.findByLabelText(new RegExp(en.auth.name.label)),
      "Priya Raman",
    );
    await userEvent.click(screen.getByRole("button", { name: en.auth.name.save }));
    expect(
      await screen.findByRole("heading", { level: 1, name: en.auth.email.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(en.auth.email.benefitUpdates)).toBeInTheDocument();
  });

  it("goes on to the email step when the name is skipped", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    await userEvent.click(await screen.findByRole("button", { name: en.auth.name.skip }));
    expect(
      await screen.findByRole("heading", { level: 1, name: en.auth.email.title }),
    ).toBeInTheDocument();
  });

  it("shows the name step's contact switch only when the page hands over its save (FLAG_BUYER_INTEREST on)", async () => {
    const saveBuilderContact = vi.fn().mockResolvedValue({ ok: true, data: { on: true } });
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    renderWithMessages(
      <PhoneSignInScreen
        siteKey="site-key"
        gate={false}
        redirectTo="/dashboard"
        alreadySignedIn={false}
        saveBuilderContact={saveBuilderContact}
      />,
    );
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    const contact = await screen.findByRole("switch", {
      name: en.buyerInterest.settings.contactLabel,
    });
    expect(contact).toHaveAttribute("aria-checked", "false");
    await userEvent.click(contact);
    await userEvent.click(screen.getByRole("button", { name: en.auth.name.skip }));
    expect(
      await screen.findByRole("heading", { level: 1, name: en.auth.email.title }),
    ).toBeInTheDocument();
    expect(saveBuilderContact).toHaveBeenCalledExactlyOnceWith({ on: true });
  });

  it("shows no contact switch on the name step without it (FLAG_BUYER_INTEREST off)", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    await screen.findByRole("heading", { level: 1, name: en.auth.name.title });
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
  });

  it("with customer email switched off, goes on from the name straight to where the visitor was headed", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    vi.mocked(saveProfileName).mockResolvedValueOnce({ ok: true, data: { name: "Priya Raman" } });
    renderScreen(false, false, false, false);
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    await userEvent.type(
      await screen.findByLabelText(new RegExp(en.auth.name.label)),
      "Priya Raman",
    );
    await userEvent.click(screen.getByRole("button", { name: en.auth.name.save }));
    await waitFor(() => expect(vi.mocked(goTo)).toHaveBeenCalledWith("/dashboard"));
    expect(
      screen.queryByRole("heading", { level: 1, name: en.auth.email.title }),
    ).not.toBeInTheDocument();
  });

  it("with customer email switched off, skipping the name also goes straight on", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    vi.mocked(verifyPhoneCode).mockResolvedValueOnce({
      ok: true,
      data: { signedIn: true, needsName: true },
    });
    renderScreen(false, false, false, false);
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.type(await screen.findByLabelText(codeWords.label), "482916");
    await userEvent.click(await screen.findByRole("button", { name: en.auth.name.skip }));
    await waitFor(() => expect(vi.mocked(goTo)).toHaveBeenCalledWith("/dashboard"));
    expect(
      screen.queryByRole("heading", { level: 1, name: en.auth.email.title }),
    ).not.toBeInTheDocument();
  });
});

describe("phone sign-in: sending the code", () => {
  it("sends the number as typed with the token, then moves to the code step with a masked number", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    renderScreen();
    await userEvent.type(field(), "98765 43210");
    await userEvent.click(sendButton());
    expect(send).toHaveBeenCalledWith({ phone: "98765 43210", captchaToken: "token-1" });
    expect(await screen.findByRole("heading", { level: 1, name: codeWords.title })).toBeVisible();
    expect(screen.getByText("+91 98••• ••210")).toBeVisible();
    expect(screen.queryByText(/9876543210/)).not.toBeInTheDocument();
  });

  it("returns to the number form from the code step", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.click(await screen.findByRole("button", { name: codeWords.changeNumber }));
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeInTheDocument();
  });

  it("starts a new human check after every request, because a token works once", async () => {
    answer({ ok: true, data: { resendAfter: 60 } });
    renderScreen();
    const before = check.mounts;
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await userEvent.click(await screen.findByRole("button", { name: codeWords.changeNumber }));
    expect(check.mounts).toBeGreaterThan(before);
  });

  it("starts a new check when sending fails, so the next try has a fresh token", async () => {
    answer({ ok: false, code: "UPSTREAM_FAILED" });
    renderScreen();
    const before = check.mounts;
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    await screen.findByText(words.unavailableTitle);
    expect(check.mounts).toBeGreaterThan(before);
  });

  it("shows how long to wait when the limit is reached, and keeps Send code off", async () => {
    answer({ ok: false, code: "RATE_LIMITED", retryAfter: 840 });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    expect(await screen.findByText(words.rateLimitedTitle)).toBeInTheDocument();
    expect(screen.getByText(/try again in 14 minutes/)).toBeInTheDocument();
    await waitFor(() => expect(sendButton()).toBeDisabled());
  });

  it("says the service is down, without blaming the number, and lets the visitor try again", async () => {
    answer({ ok: false, code: "UPSTREAM_FAILED" });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    expect(await screen.findByText(words.unavailableTitle)).toBeInTheDocument();
    expect(screen.getByText(words.unavailableBody)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: words.tryAgain }));
    expect(screen.queryByText(words.unavailableTitle)).not.toBeInTheDocument();
    expect(field()).toHaveValue("9876543210");
  });

  it("shows the human-check message when the server refuses the token", async () => {
    answer({
      ok: false,
      code: "VALIDATION",
      fieldErrors: { captchaToken: [{ key: "validation.captchaFailed" }] },
    });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    check.status = "checking"; // the new check the refusal starts has not finished yet
    await userEvent.click(sendButton());
    expect(await screen.findByText(words.captchaFailedTitle)).toBeInTheDocument();
    await waitFor(() => expect(sendButton()).toBeDisabled());
  });

  it("shows the server's verdict on the number when it differs from the quick check", async () => {
    answer({
      ok: false,
      code: "VALIDATION",
      fieldErrors: { phone: [{ key: "validation.phoneUnsupported" }] },
    });
    renderScreen();
    await userEvent.type(field(), "9876543210");
    await userEvent.click(sendButton());
    expect(await screen.findByText(en.validation.phoneUnsupported)).toBeInTheDocument();
  });

  it("keeps what the visitor typed when sending fails", async () => {
    answer({ ok: false, code: "INTERNAL", requestId: "req-1" });
    renderScreen();
    await userEvent.type(field(), "98765 43210");
    await userEvent.click(sendButton());
    await screen.findByText(words.unavailableTitle);
    expect(field()).toHaveValue("98765 43210");
  });
});
