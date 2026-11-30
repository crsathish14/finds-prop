// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ContactSettingCard } from "../contact-setting-card";
import { InterestNotice } from "../interest-notice";

// UT-interest-notice (ADR-226): the call-back notice and the contact setting, drawn from what they are given.

const QUESTION = "Interested in Kadal Vista? Would you like the builder to call you?";

function notice(overrides: Partial<Parameters<typeof InterestNotice>[0]> = {}) {
  const handlers = {
    onCallBack: vi.fn(),
    onNotNow: vi.fn(),
    onClose: vi.fn(),
    onPause: vi.fn(),
    onResume: vi.fn(),
  };
  render(
    <InterestNotice
      question={QUESTION}
      callBackLabel="Call back"
      notNowLabel="Not now"
      closeLabel="Close"
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
}

describe("UT-interest-notice: the call-back notice", () => {
  it("asks the question, named by it, with Call back, Not now and Close", () => {
    const handlers = notice();
    const region = screen.getByRole("region", { name: QUESTION });
    expect(region).toHaveAttribute("aria-live", "polite");
    fireEvent.click(screen.getByRole("button", { name: "Call back" }));
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(handlers.onCallBack).toHaveBeenCalledTimes(1);
    expect(handlers.onNotNow).toHaveBeenCalledTimes(1);
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  });

  it("pauses while hovered or focused and resumes after", () => {
    const handlers = notice();
    const region = screen.getByRole("region", { name: QUESTION });
    fireEvent.pointerEnter(region);
    fireEvent.pointerLeave(region);
    fireEvent.focus(screen.getByRole("button", { name: "Not now" }));
    fireEvent.blur(screen.getByRole("button", { name: "Not now" }));
    expect(handlers.onPause).toHaveBeenCalledTimes(2);
    expect(handlers.onResume).toHaveBeenCalledTimes(2);
  });

  it("closes with Escape", () => {
    const handlers = notice();
    fireEvent.keyDown(screen.getByRole("button", { name: "Call back" }), { key: "Escape" });
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  });

  it("shows the thank-you instead of the question, with only Close", () => {
    notice({ thanks: "Thanks. We'll pass your request to the builder." });
    expect(screen.getByText("Thanks. We'll pass your request to the builder.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Call back" })).toBeNull();
    expect(screen.getByRole("button", { name: "Close" })).toBeVisible();
  });

  it("makes the buttons wait while the answer is sent", () => {
    notice({ pending: true });
    expect(screen.getByRole("button", { name: "Not now" })).toBeDisabled();
  });

  it("draws a line that shrinks over the time left, standing full while stopped", () => {
    notice({ countdown: { ms: 8_000, running: true } });
    const line = document.querySelector<HTMLElement>('[data-slot="notice-countdown"]');
    expect(line).not.toBeNull();
    expect(line).toHaveAttribute("aria-hidden", "true");
    expect(line).toHaveClass("animate-notice-countdown");
    expect(line?.style.getPropertyValue("--notice-countdown")).toBe("8000ms");
    document.body.innerHTML = "";
    notice({ countdown: { ms: 8_000, running: false } });
    const stopped = document.querySelector('[data-slot="notice-countdown"]');
    expect(stopped).not.toHaveClass("animate-notice-countdown");
  });

  it("draws no line without a countdown", () => {
    notice();
    expect(document.querySelector('[data-slot="notice-countdown"]')).toBeNull();
  });
});

describe("UT-interest-notice: the contact setting", () => {
  it("is a switch named by its label and described by its hint", () => {
    const change = vi.fn();
    render(
      <ContactSettingCard
        label="Let builders and agents contact me"
        hint="You can turn this off at any time."
        checked={false}
        onCheckedChange={change}
      />,
    );
    const toggle = screen.getByRole("switch", { name: "Let builders and agents contact me" });
    expect(toggle).toHaveAccessibleDescription("You can turn this off at any time.");
    fireEvent.click(toggle);
    expect(change).toHaveBeenCalledWith(true);
  });
});
