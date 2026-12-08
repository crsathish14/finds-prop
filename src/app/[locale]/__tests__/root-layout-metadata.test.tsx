import { beforeEach, describe, expect, it, vi } from "vitest";
import en from "@/i18n/messages/en.json";

const state = vi.hoisted(() => ({ aiSearch: false }));

// next/font only works inside the Next.js build; the class names do not matter to this test.
vi.mock("@/styles/fonts", () => ({ fontVariables: "" }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "en",
  getTranslations: async (namespace: "meta") => (key: keyof typeof en.meta) => en[namespace][key],
}));
vi.mock("@/features/site", () => ({
  getFeatureFlags: () => ({ aiSearch: state.aiSearch }),
}));

const { generateMetadata } = await import("../layout");

beforeEach(() => {
  state.aiSearch = false;
});

describe("the site's default description (FR-PUB-14)", () => {
  it("speaks of the AI search only while FLAG_AI_SEARCH is on", async () => {
    state.aiSearch = true;
    const metadata = await generateMetadata();
    expect(metadata.description).toBe(en.meta.description);
    expect(metadata.description).toContain("AI-powered search");
  });

  it("is the plain description while the AI search is off", async () => {
    const metadata = await generateMetadata();
    expect(metadata.description).toBe(en.meta.descriptionNoAi);
    expect(metadata.description).not.toMatch(/AI/);
  });

  it("keeps the site name and its title template", async () => {
    const metadata = await generateMetadata();
    expect(metadata.title).toEqual({ default: "findsprop", template: "%s · findsprop" });
  });
});
