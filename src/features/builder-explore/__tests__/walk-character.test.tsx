// @vitest-environment jsdom
import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MAN, WalkCharacter, WalkCharacterAuto, WalkCharacterDriven } from "..";

function setReducedMotion(reduced: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query: string) =>
      ({
        matches: reduced && query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addEventListener() {},
        removeEventListener() {},
        addListener() {},
        removeListener() {},
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

/** requestAnimationFrame driven by hand: each `advance` runs the waiting callbacks at a later time. */
function fakeFrames() {
  let now = 0;
  let nextId = 0;
  let queue = new Map<number, FrameRequestCallback>();
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    nextId += 1;
    queue.set(nextId, callback);
    return nextId;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((id) => {
    queue.delete(id);
  });
  vi.spyOn(performance, "now").mockImplementation(() => now);
  return {
    get waiting() {
      return queue.size;
    },
    advance(ms: number) {
      now += ms;
      const due = [...queue.values()];
      queue = new Map();
      act(() => due.forEach((callback) => callback(now)));
    },
  };
}

const svgOf = (container: HTMLElement) => {
  const svg = container.querySelector("svg");
  if (!svg) throw new Error("no svg");
  return svg;
};
/** The joint angles drawn, so two renders can be compared. */
const drawn = (container: HTMLElement) =>
  [...container.querySelectorAll("[transform]")].map((node) => node.getAttribute("transform"));

afterEach(() => vi.restoreAllMocks());

describe("WalkCharacter", () => {
  it("is decoration by default and an image when given a label", () => {
    const { container, rerender } = render(<WalkCharacter />);
    expect(svgOf(container)).toHaveAttribute("aria-hidden", "true");
    expect(svgOf(container)).not.toHaveAttribute("role");
    rerender(<WalkCharacter label="A man walking" />);
    expect(svgOf(container)).toHaveAttribute("role", "img");
    expect(svgOf(container)).toHaveAccessibleName("A man walking");
  });

  it("marks the look, view and facing, and mirrors him when facing left", () => {
    const { container, rerender } = render(<WalkCharacter state="walking" phase={0.2} />);
    const svg = svgOf(container);
    expect(svg).toHaveAttribute("data-look", MAN.id);
    expect(svg).toHaveAttribute("data-view", "side");
    expect(svg).toHaveAttribute("data-facing", "right");
    expect(container.querySelector('[transform*="scale(-1 1)"]')).toBeNull();
    rerender(<WalkCharacter state="walking" phase={0.2} facing="left" />);
    expect(svgOf(container)).toHaveAttribute("data-facing", "left");
    expect(container.querySelector('[transform="translate(120 0) scale(-1 1)"]')).not.toBeNull();
  });

  it("draws a different pose for a different phase, and the same pose a cycle later", () => {
    const first = render(<WalkCharacter state="walking" phase={0.1} />);
    const before = drawn(first.container);
    first.rerender(<WalkCharacter state="walking" phase={0.6} />);
    expect(drawn(first.container)).not.toEqual(before);
    first.rerender(<WalkCharacter state="walking" phase={1.1} />);
    expect(drawn(first.container)).toEqual(before);
  });

  it("faces the visitor once turned, with the far arm's watch", () => {
    const { container } = render(<WalkCharacter state="turnToViewer" turn={1} />);
    expect(svgOf(container)).toHaveAttribute("data-view", "front");
    expect(container.querySelectorAll(".wc-eye")).toHaveLength(2);
    expect(container.querySelectorAll(".wc-watch")).toHaveLength(1);
  });

  it("draws separate cut-out parts: two legs and two arms in side view", () => {
    const { container } = render(<WalkCharacter state="walking" phase={0.3} />);
    expect(container.querySelectorAll(".wc-leg")).toHaveLength(2);
    expect(container.querySelectorAll(".wc-arm")).toHaveLength(2);
    expect(container.querySelectorAll(".wc-far")).toHaveLength(2);
    expect(container.querySelectorAll(".wc-head")).toHaveLength(1);
  });
});

describe("WalkCharacterAuto", () => {
  it("walks on its own, frame after frame", () => {
    setReducedMotion(false);
    const frames = fakeFrames();
    const { container } = render(<WalkCharacterAuto state="walking" />);
    const start = drawn(container);
    frames.advance(16);
    frames.advance(200);
    expect(drawn(container)).not.toEqual(start);
    expect(frames.waiting).toBe(1);
  });

  it("stands still under reduced motion and asks for no frames", () => {
    setReducedMotion(true);
    const frames = fakeFrames();
    const { container } = render(<WalkCharacterAuto state="walking" />);
    const standing = render(<WalkCharacter state="standing" />);
    expect(drawn(container)).toEqual(drawn(standing.container));
    expect(frames.waiting).toBe(0);
  });

  it("is already facing the visitor under reduced motion", () => {
    setReducedMotion(true);
    fakeFrames();
    const { container } = render(<WalkCharacterAuto state="turnToViewer" />);
    expect(svgOf(container)).toHaveAttribute("data-view", "front");
  });

  it("stops asking for frames once a single turn and wave are over", () => {
    setReducedMotion(false);
    const frames = fakeFrames();
    const { container } = render(<WalkCharacterAuto state="turnToViewer" />);
    for (let index = 0; index < 60; index += 1) frames.advance(100);
    expect(svgOf(container)).toHaveAttribute("data-view", "front");
    expect(frames.waiting).toBe(0);
  });

  it("does not animate standing", () => {
    setReducedMotion(false);
    const frames = fakeFrames();
    render(<WalkCharacterAuto state="standing" />);
    expect(frames.waiting).toBe(0);
  });
});

describe("WalkCharacterDriven", () => {
  it("stands until the steps change, walks while they change and settles when they stop", () => {
    setReducedMotion(false);
    const frames = fakeFrames();
    const standing = render(<WalkCharacter state="standing" />);
    const { container, rerender } = render(<WalkCharacterDriven steps={0} />);
    expect(drawn(container)).toEqual(drawn(standing.container));
    expect(frames.waiting).toBe(0);

    rerender(<WalkCharacterDriven steps={0.5} />);
    frames.advance(16);
    const walking = render(<WalkCharacter state="walking" phase={0.25} />);
    expect(drawn(container)).toEqual(drawn(walking.container));

    for (let index = 0; index < 40; index += 1) frames.advance(16);
    expect(drawn(container)).toEqual(drawn(standing.container));
    expect(frames.waiting).toBe(0);
  });

  it("turns to the way he is going with facing auto", () => {
    setReducedMotion(false);
    fakeFrames();
    const { container, rerender } = render(<WalkCharacterDriven steps={2} facing="auto" />);
    expect(svgOf(container)).toHaveAttribute("data-facing", "right");
    rerender(<WalkCharacterDriven steps={1.5} facing="auto" />);
    expect(svgOf(container)).toHaveAttribute("data-facing", "left");
    rerender(<WalkCharacterDriven steps={1.8} facing="auto" />);
    expect(svgOf(container)).toHaveAttribute("data-facing", "right");
  });

  it("stays standing under reduced motion while the steps change", () => {
    setReducedMotion(true);
    const frames = fakeFrames();
    const standing = render(<WalkCharacter state="standing" />);
    const { container, rerender } = render(<WalkCharacterDriven steps={0} />);
    rerender(<WalkCharacterDriven steps={0.5} />);
    expect(drawn(container)).toEqual(drawn(standing.container));
    expect(frames.waiting).toBe(0);
  });
});
