import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";
import en from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import { NO_NEEDS, type BuyerMemory } from "../../buyer-memory/needs";
import { buyerMemorySection } from "../buyer-memory";

const translate = createTranslator({ locale: "en", messages: en }) as unknown as Translate;

const AGREED: BuyerMemory = {
  needs: { ...NO_NEEDS, areas: ["Porur"] },
  liked: [],
  likedKinds: [],
  skipped: [],
  consentedAt: "2026-12-01T10:00:00.000Z",
  declinedAt: null,
};

const section = (emails?: Parameters<typeof buyerMemorySection>[0]["emails"], memory = AGREED) =>
  buyerMemorySection({
    memory,
    newVisit: false,
    translate,
    ...(emails === undefined ? {} : { emails }),
  });

describe("UT-ai-match-emails-prompt: what the model is told about the match emails (ADR-250)", () => {
  it("says nothing about emails when the server does not offer them", () => {
    expect(section()).not.toMatch(/daily email|match email|emails yourself/iu);
  });

  it("tells the model never to offer them itself while they are off, and how to stop them while on", () => {
    expect(section({ on: false })).toContain("Never offer, promise or turn on emails yourself");
    expect(section({ on: true })).toContain("They get a daily email of new matches");
    expect(section({ on: true })).toContain("forget_me stops it too");
  });

  it("answers each press with the button's own words, and a missing email kindly", () => {
    const yes = JSON.stringify(en.ai.replies.emailMatchesYes);
    expect(section({ on: true, answered: "on" })).toContain(`pressed ${yes}`);
    expect(section({ on: false, answered: "off" })).toContain(
      `pressed ${JSON.stringify(en.ai.replies.emailMatchesNo)} to the match emails`,
    );
    expect(section({ on: false, answered: "no_email" })).toContain("add one on My dashboard");
  });

  it("never reaches a buyer who did not agree to be remembered", () => {
    const stranger: BuyerMemory = { ...AGREED, consentedAt: null };
    expect(section({ on: false }, stranger)).not.toMatch(/daily email/iu);
  });
});
