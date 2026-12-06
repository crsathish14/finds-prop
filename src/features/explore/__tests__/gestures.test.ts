import { describe, expect, it } from "vitest";
import { Gestures, TAP_MAX_MS, TAP_SLOP } from "../camera/gestures";

describe("UT-explore-gestures: drag turns, pinch zooms, a still press is a tap (ADR-234)", () => {
  it("calls a press that moved less than the slop a tap", () => {
    const gestures = new Gestures();
    gestures.down(1, 100, 100, 0);
    expect(gestures.move(1, 102, 101)).toBeNull();
    expect(gestures.up(1, 102, 101, 120)).toEqual({ type: "tap", east: 102, up: 101 });
  });

  it("drags once the pointer moves past the slop, and that is not a tap", () => {
    const gestures = new Gestures();
    gestures.down(1, 100, 100, 0);
    expect(gestures.move(1, 100 + TAP_SLOP + 5, 100)).toEqual({
      type: "drag",
      dx: TAP_SLOP + 5,
      dy: 0,
    });
    expect(gestures.move(1, 120, 104)).toEqual({
      type: "drag",
      dx: 120 - (100 + TAP_SLOP + 5),
      dy: 4,
    });
    expect(gestures.up(1, 120, 104, 300)).toBeNull();
  });

  it("pinches with two fingers: apart comes closer, together goes further, and lifting is no tap", () => {
    const gestures = new Gestures();
    gestures.down(1, 100, 100, 0);
    gestures.down(2, 200, 100, 0);
    const apart = gestures.move(2, 300, 100);
    expect(apart).toEqual({ type: "pinch", factor: 0.5 });
    const together = gestures.move(2, 150, 100);
    expect(together?.type).toBe("pinch");
    expect((together as { factor: number }).factor).toBeGreaterThan(1);
    expect(gestures.up(2, 150, 100, 50)).toBeNull();
    expect(gestures.up(1, 100, 100, 60)).toBeNull();
  });

  it("does not call a long press a tap", () => {
    const gestures = new Gestures();
    gestures.down(1, 10, 10, 0);
    expect(gestures.up(1, 10, 10, TAP_MAX_MS + 1)).toBeNull();
  });

  it("forgets a cancelled pointer", () => {
    const gestures = new Gestures();
    gestures.down(1, 10, 10, 0);
    gestures.cancel(1);
    expect(gestures.active).toBe(0);
    expect(gestures.move(1, 50, 50)).toBeNull();
  });
});
