// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";

// UT-buyer-interest-notice-host (ADR-226): when the notice asks, what it says, the 8 seconds, and the answers.

const actions = vi.hoisted(() => ({
  next: vi.fn(),
  answer: vi.fn(),
}));
vi.mock("../actions", () => ({
  nextInterestNoticeAction: actions.next,
  answerInterestNoticeAction: actions.answer,
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/projects/kadal-vista" }));
vi.mock("@/lib/notify", () => ({ notify: { error: vi.fn(), success: vi.fn() } }));

const { InterestNoticeHost, NOTICE_SHOW_MS, TYPING_PAUSE_MS } =
  await import("../interest-notice.client");
const { setChatBusy } = await import("@/lib/interest-signals");

const PROJECT = {
  kind: "project",
  key: "kadal-vista",
  name: "Kadal Vista",
  poster: "builder",
} as const;
const AGENT_HOME = {
  kind: "home",
  key: "k3m9p2xw",
  name: "Sea view apartment",
  poster: "agent",
} as const;

async function mount() {
  renderWithMessages(<InterestNoticeHost />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1_600);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();
  actions.next.mockReset();
  actions.answer.mockReset();
  actions.answer.mockResolvedValue({ ok: true, data: { answered: true } });
  setChatBusy(false);
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("UT-buyer-interest-notice-host", () => {
  it("asks the builder question for a project and goes after 8 seconds untouched", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: PROJECT } });
    await mount();
    expect(actions.next).toHaveBeenCalledWith({});
    expect(
      screen.getByText("Interested in Kadal Vista? Would you like the builder to call you?"),
    ).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(NOTICE_SHOW_MS);
    });
    expect(screen.queryByText(/Interested in Kadal Vista/)).toBeNull();
  });

  it("stays while hovered, its line standing full, and counts down again in full after", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: PROJECT } });
    await mount();
    const line = () => document.querySelector('[data-slot="notice-countdown"]');
    expect(line()).toHaveAttribute("data-running", "true");
    expect(line()).toHaveStyle({ "--notice-countdown": `${NOTICE_SHOW_MS}ms` });
    fireEvent.pointerEnter(screen.getByRole("region"));
    expect(line()).toHaveAttribute("data-running", "false");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(NOTICE_SHOW_MS * 2);
    });
    expect(screen.getByText(/Interested in Kadal Vista/)).toBeVisible();
    fireEvent.pointerLeave(screen.getByRole("region"));
    expect(line()).toHaveAttribute("data-running", "true");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(NOTICE_SHOW_MS);
    });
    expect(screen.queryByText(/Interested in Kadal Vista/)).toBeNull();
  });

  it("asks the owner question for a home, and thanks naming the agent after Call back", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: AGENT_HOME } });
    await mount();
    expect(
      screen.getByText("Interested in Sea view apartment? Would you like the owner to call you?"),
    ).toBeVisible();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Call back" }));
    });
    expect(actions.answer).toHaveBeenCalledWith({
      kind: "home",
      key: "k3m9p2xw",
      answer: "call_back",
    });
    expect(screen.getByText("Thanks. We'll pass your request to the agent.")).toBeVisible();
  });

  it("sends Not now and goes", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: PROJECT } });
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    });
    expect(actions.answer).toHaveBeenCalledWith({
      kind: "project",
      key: "kadal-vista",
      answer: "not_now",
    });
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("never asks while the visitor is typing or the chat is answering", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: PROJECT } });
    const box = document.createElement("textarea");
    document.body.append(box);
    box.focus();
    renderWithMessages(<InterestNoticeHost />);
    fireEvent.keyDown(box, { key: "a" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_600);
    });
    expect(actions.next).not.toHaveBeenCalled();
    box.blur();
    setChatBusy(true);
    window.dispatchEvent(new Event("findsprop:interest"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(actions.next).not.toHaveBeenCalled();
  });

  it("asks after the chat answers though its box keeps focus, once typing has stopped", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: PROJECT } });
    const box = document.createElement("textarea");
    document.body.append(box);
    box.focus();
    renderWithMessages(<InterestNoticeHost />);
    fireEvent.keyDown(box, { key: "Enter" });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(TYPING_PAUSE_MS);
    });
    expect(actions.next).not.toHaveBeenCalled();
    setChatBusy(true);
    setChatBusy(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_100);
    });
    expect(document.activeElement).toBe(box);
    expect(actions.next).toHaveBeenCalledWith({});
    expect(screen.getByText(/Interested in Kadal Vista/)).toBeVisible();
  });

  it("does not ask again the same day once a notice was shown", async () => {
    actions.next.mockResolvedValue({ ok: true, data: { notice: PROJECT } });
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Close" }));
      await vi.advanceTimersByTimeAsync(30_000);
    });
    window.dispatchEvent(new Event("findsprop:interest"));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(actions.next).toHaveBeenCalledTimes(1);
    expect(actions.answer).toHaveBeenCalledWith({
      kind: "project",
      key: "kadal-vista",
      answer: "close",
    });
  });
});
