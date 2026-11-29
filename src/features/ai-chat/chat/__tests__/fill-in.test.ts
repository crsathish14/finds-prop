import { describe, expect, it } from "vitest";
import { blankIn } from "../fill-in";

describe("UT-ai-chat-fill-in: a reply button with a blank", () => {
  it("finds the first run of two or more underscores", () => {
    expect(blankIn("My budget is ₹___ per month.")).toEqual({ start: 14, end: 17 });
    expect(blankIn("I need __ bedrooms and ___ baths")).toEqual({ start: 7, end: 9 });
  });

  it("treats words without a blank as complete", () => {
    expect(blankIn("Show rentals across all areas")).toBeNull();
    expect(blankIn("snake_case is one underscore")).toBeNull();
  });
});
