// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/i18n/messages/en.json";

const state = vi.hoisted(() => ({ aiSearch: false, session: null as object | null }));
const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), unstable_rethrow: vi.fn() }));
vi.mock("@/features/auth", () => ({ InlinePhoneSignIn: () => <p>phone step</p> }));
vi.mock("@/server/auth/get-session-view", () => ({ getSessionView: async () => state.session }));
vi.mock("@/server/logger", () => ({ logger: { error: vi.fn() } }));
vi.mock("@/lib/public-env", () => ({ publicEnv: {} }));

vi.mock("server-only", () => ({}));
vi.mock("@/features/site", () => ({
  getFeatureFlags: () => ({
    aiSearch: state.aiSearch,
    mapView: false,
    pgListings: false,
    buyerInterest: false,
    explore3d: false,
  }),
  getTranslate: async () => (key: string) => {
    const found = key
      .split(".")
      .reduce<unknown>(
        (node, part) => (node as Record<string, unknown> | undefined)?.[part],
        messages,
      );
    return typeof found === "string" ? found : key;
  },
}));

import { AskAboutButton, AskProjectButton, AskProjectFallback } from "../ask-about-button";
import { AskProjectGate } from "../ask-project-gate.client";

// UT-ai-ask-about (AI-P7-T01): the buttons are absent while the flag is off, and are links that carry ids only.

async function show(subject: Parameters<typeof AskAboutButton>[0]["subject"]) {
  return render(await AskAboutButton({ subject }));
}

describe("AskAboutButton", () => {
  beforeEach(() => {
    state.aiSearch = false;
    state.session = null;
    push.mockClear();
  });

  it("draws nothing for any subject while FLAG_AI_SEARCH is off", async () => {
    for (const subject of [
      { kind: "home", shortId: "k3m9p2xw" },
      { kind: "project", slug: "green-park" },
      { kind: "compare", shortIds: ["k3m9p2xw", "b4c5d6e7"] },
    ] as const) {
      const { container } = await show(subject);
      expect(container).toBeEmptyDOMElement();
    }
  });

  it("is a link to the chat with the home's id", async () => {
    state.aiSearch = true;
    await show({ kind: "home", shortId: "k3m9p2xw" });
    expect(screen.getByRole("link", { name: "Ask about this home" })).toHaveAttribute(
      "href",
      "/ai-search?home=k3m9p2xw",
    );
  });

  it("is a link to the chat with the project's slug", async () => {
    state.aiSearch = true;
    await show({ kind: "project", slug: "green-park" });
    expect(screen.getByRole("link", { name: "Ask about this project" })).toHaveAttribute(
      "href",
      "/ai-search?project=green-park",
    );
  });

  it("is a link to the chat with the compared ids", async () => {
    state.aiSearch = true;
    await show({ kind: "compare", shortIds: ["k3m9p2xw", "b4c5d6e7"] });
    expect(screen.getByRole("link", { name: "Ask about these homes" })).toHaveAttribute(
      "href",
      "/ai-search?compare=k3m9p2xw,b4c5d6e7",
    );
  });
});

// UT-ai-ask-about-project: the chat gives a guest no project (ADR-171), so a guest signs in before going there.

const wrap = (node: ReactNode) => (
  <NextIntlClientProvider locale="en" messages={messages}>
    {node}
  </NextIntlClientProvider>
);
const NAME = "Ask about this project";

describe("AskProjectButton", () => {
  beforeEach(() => {
    state.aiSearch = true;
    state.session = null;
    push.mockClear();
  });

  it("draws nothing while FLAG_AI_SEARCH is off", async () => {
    state.aiSearch = false;
    expect(await AskProjectButton({ slug: "green-park" })).toBeNull();
    expect(await AskProjectFallback({ slug: "green-park" })).toBeNull();
  });

  it("opens the sign-in for a guest instead of going to the chat", async () => {
    render(wrap(await AskProjectButton({ slug: "green-park" })));
    expect(screen.queryByRole("link")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: NAME }));
    expect(
      await screen.findByRole("dialog", { name: messages.ai.askSignIn.title }),
    ).toHaveTextContent("phone step");
    expect(push).not.toHaveBeenCalled();
  });

  it("is a link to the chat for a signed-in visitor", async () => {
    state.session = {};
    render(wrap(await AskProjectButton({ slug: "green-park" })));
    expect(screen.getByRole("link", { name: NAME })).toHaveAttribute(
      "href",
      "/ai-search?project=green-park",
    );
  });

  it("goes to the chat once a guest who pressed it has signed in", async () => {
    const gate = (signedIn: boolean) =>
      wrap(
        <AskProjectGate href="/ai-search?project=green-park" signedIn={signedIn} label={NAME}>
          <p>phone step</p>
        </AskProjectGate>,
      );
    const view = render(gate(false));
    await userEvent.click(screen.getByRole("button", { name: NAME }));
    view.rerender(gate(true));
    expect(push).toHaveBeenCalledWith("/ai-search?project=green-park");
  });

  it("does not move a visitor who signed in some other way", () => {
    const gate = (signedIn: boolean) =>
      wrap(
        <AskProjectGate href="/ai-search?project=green-park" signedIn={signedIn} label={NAME}>
          <p>phone step</p>
        </AskProjectGate>,
      );
    const view = render(gate(false));
    view.rerender(gate(true));
    expect(push).not.toHaveBeenCalled();
  });
});
