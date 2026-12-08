import { describe, expect, it } from "vitest";
import { HOME_SECTION_KEYS, resolveHomeOrder } from "../home-order";

describe("resolveHomeOrder", () => {
  it("is the built-in order when nothing is saved", () => {
    expect(resolveHomeOrder()).toEqual([...HOME_SECTION_KEYS]);
    expect(resolveHomeOrder([])).toEqual([...HOME_SECTION_KEYS]);
  });

  it("puts Star of the month right after Resale and rent in the built-in order", () => {
    const order = resolveHomeOrder();
    expect(order.indexOf("starOfMonth")).toBe(order.indexOf("featured") + 1);
  });

  it("inserts a section the saved list leaves out right after the one before it in the built-in order", () => {
    // A site saved before Star of the month existed: it appears under Resale and rent, not at the bottom.
    expect(
      resolveHomeOrder([
        "discovery",
        "featured",
        "newLaunches",
        "spotlight",
        "projectTypes",
        "newest",
        "whyUs",
        "cta",
      ]),
    ).toEqual([
      "discovery",
      "featured",
      "starOfMonth",
      "newLaunches",
      "spotlight",
      "projectTypes",
      "newest",
      "whyUs",
      "cta",
    ]);
  });

  it("follows the admin's own placement of the section before it", () => {
    expect(resolveHomeOrder(["cta", "newest", "featured", "discovery"])).toEqual([
      "cta",
      "newest",
      "whyUs",
      "featured",
      "starOfMonth",
      "newLaunches",
      "spotlight",
      "projectTypes",
      "discovery",
    ]);
  });

  it("keeps the saved order, drops unknown and repeated keys, and places missing sections after their predecessors", () => {
    expect(resolveHomeOrder(["cta", "nonsense", "featured", "cta"])).toEqual([
      "discovery",
      "cta",
      "featured",
      "starOfMonth",
      "newLaunches",
      "spotlight",
      "projectTypes",
      "newest",
      "whyUs",
    ]);
  });

  it("keeps a saved Star of the month where the admin put it", () => {
    expect(resolveHomeOrder(["starOfMonth", "cta"])).toEqual([
      "discovery",
      "featured",
      "starOfMonth",
      "newLaunches",
      "spotlight",
      "projectTypes",
      "newest",
      "whyUs",
      "cta",
    ]);
  });

  it("always returns every section exactly once", () => {
    const order = resolveHomeOrder(["whyUs", "newest"]);
    expect(order).toHaveLength(HOME_SECTION_KEYS.length);
    expect(new Set(order).size).toBe(HOME_SECTION_KEYS.length);
  });
});
