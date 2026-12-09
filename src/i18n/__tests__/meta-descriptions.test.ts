import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en.json";

/** Search engines cut a description at about this many characters; share cards cut sooner. */
const MAX_LENGTH = 160;

function message(key: string): string {
  let node: unknown = en;
  for (const part of key.split(".")) node = (node as Record<string, unknown>)[part];
  if (typeof node !== "string") throw new Error(`no message ${key}`);
  return node;
}

/** Typical values for each placeholder, as long as real ones tend to be. */
const TYPICAL: Record<string, string> = {
  title: "Apartments for sale in Velachery, 3 BHK, under ₹1 crore",
  name: "Prestige Lakeside Habitat",
  developer: "Sunrise Constructions",
  locality: "Velachery",
};

function filled(key: string): string {
  return message(key).replace(/\{(\w+)\}/g, (_match, name: string) => {
    const value = TYPICAL[name];
    if (value === undefined) throw new Error(`no typical value for {${name}} in ${key}`);
    return value;
  });
}

const DESCRIPTION_KEYS = [
  "meta.description",
  "meta.descriptionNoAi",
  "results.meta.description",
  "results.meta.descriptionAll",
  "property.page.metaFallback",
  "projects.list.metaDescription",
  "projects.page.metaFallback",
  "builderPage.metaFallback",
  "agents.page.metaFallback",
  "blog.page.metaDescription",
  "careers.page.metaDescription",
  "faq.meta.description",
  "contact.meta.description",
  "legal.description.privacy",
  "legal.description.terms",
  "legal.description.refund",
  "legal.description.cookies",
  "postProperty.metaDescription",
  "compare.metaDescription",
];

describe("the page descriptions (they are also the share-card text)", () => {
  it.each(DESCRIPTION_KEYS)("%s is filled in and at most 160 characters", (key) => {
    const text = filled(key);
    expect(text.trim()).not.toBe("");
    expect(text.length).toBeLessThanOrEqual(MAX_LENGTH);
  });

  it("writes the brand in lowercase", () => {
    for (const key of DESCRIPTION_KEYS) {
      expect(message(key)).not.toMatch(/Find ?Prop/);
    }
  });

  it("has a tagline for the home tab that is short enough for a tab", () => {
    expect(message("meta.homeTitle")).toBe(
      "findsprop · Plots, apartments, villas and houses in Tamil Nadu",
    );
    expect(message("meta.title")).toBe("findsprop");
  });
});
