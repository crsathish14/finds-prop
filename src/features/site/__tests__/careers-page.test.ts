import { describe, expect, it, vi } from "vitest";
import {
  CAREERS_PAGE_STARTING_WORDS,
  resolveCareersPage,
  type CareersPageContent,
} from "../careers-page";
import { SITE_DEFAULTS } from "../defaults";
import { mergeSiteSettings } from "../merge";
import {
  CAREERS_PAGE_LIMITS,
  careersPageSchema,
  isCareersPictureAddress,
  SITE_SETTING_SCHEMAS,
  type CareersPageSettings,
} from "../schemas";

const log = () => ({ warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() });

const SAVED: CareersPageSettings = {
  eyebrow: "Work with us",
  headline: "Build homes with us",
  emphasis: "homes",
  text: "A saved sentence.",
  buttonLabel: "Jobs",
  imageUrl: "",
  imageAlt: "",
  howWeWork: { show: true, heading: "Our way", points: [{ title: "Be kind.", text: "Always." }] },
  openJobsHeading: "Roles",
  howToApply: { show: true, heading: "Steps", steps: [{ title: "Apply.", text: "Soon." }] },
  metaTitle: "Careers page",
  metaDescription: "A saved description.",
};

describe("the starting words (WEB-BL-022)", () => {
  it("are the owner's approved words and pass the same shape the admin saves", () => {
    expect(careersPageSchema.safeParse(CAREERS_PAGE_STARTING_WORDS).success).toBe(true);
    expect(CAREERS_PAGE_STARTING_WORDS.headline).toBe("Help people find the right home.");
    expect(CAREERS_PAGE_STARTING_WORDS.howWeWork.points).toHaveLength(4);
    expect(CAREERS_PAGE_STARTING_WORDS.howToApply.steps).toHaveLength(3);
  });

  it("are used while nothing is saved, and also when the stored row has no headline", () => {
    const starting = resolveCareersPage(undefined);
    expect(starting.headline).toBe("Help people find the right home.");
    expect(starting.howWeWork?.points[0]?.title).toBe("Start with the buyer.");
    expect(resolveCareersPage({})).toEqual(starting);
    expect(resolveCareersPage({ eyebrow: "only this" })).toEqual(starting);
    expect(resolveCareersPage({ headline: "   " })).toEqual(starting);
  });

  it("are the site's defaults for nothing saved", () => {
    expect(SITE_DEFAULTS.careers_page).toEqual({});
  });
});

describe("a saved page replaces the starting words whole", () => {
  it("uses the stored words and nothing of the starting words", () => {
    const content = resolveCareersPage(SAVED);
    expect(content).toEqual<CareersPageContent>({
      eyebrow: "Work with us",
      headline: "Build homes with us",
      emphasis: "homes",
      text: "A saved sentence.",
      buttonLabel: "Jobs",
      howWeWork: { heading: "Our way", points: [{ title: "Be kind.", text: "Always." }] },
      openJobsHeading: "Roles",
      howToApply: { heading: "Steps", steps: [{ title: "Apply.", text: "Soon." }] },
      metaTitle: "Careers page",
      metaDescription: "A saved description.",
    });
  });

  it("leaves out an empty or space-only box instead of falling back", () => {
    const content = resolveCareersPage({
      ...SAVED,
      eyebrow: "",
      text: "   ",
      buttonLabel: "",
      openJobsHeading: "",
      metaDescription: "",
    });
    expect(content.eyebrow).toBeUndefined();
    expect(content.text).toBeUndefined();
    expect(content.buttonLabel).toBeUndefined();
    expect(content.openJobsHeading).toBeUndefined();
    expect(content.metaDescription).toBeUndefined();
    expect(content.headline).toBe("Build homes with us");
  });

  it("leaves out a hidden section, and a section with nothing in it", () => {
    expect(
      resolveCareersPage({ ...SAVED, howWeWork: { ...SAVED.howWeWork, show: false } }).howWeWork,
    ).toBeUndefined();
    expect(
      resolveCareersPage({ ...SAVED, howToApply: { show: true, heading: "Steps", steps: [] } })
        .howToApply,
    ).toBeUndefined();
    expect(
      resolveCareersPage({
        ...SAVED,
        howWeWork: { show: true, heading: "Our way", points: [{ title: " ", text: "" }] },
      }).howWeWork,
    ).toBeUndefined();
  });

  it("keeps a point with only a title or only a text, and drops the heading when it is empty", () => {
    const content = resolveCareersPage({
      ...SAVED,
      howWeWork: {
        show: true,
        heading: "",
        points: [
          { title: "Only a title.", text: "" },
          { title: "", text: "Only a text." },
        ],
      },
    });
    expect(content.howWeWork).toEqual({
      points: [{ title: "Only a title." }, { text: "Only a text." }],
    });
  });

  it("a section absent from the stored row is not drawn", () => {
    const content = resolveCareersPage({ headline: "Just this" });
    expect(content).toEqual({ headline: "Just this" });
  });
});

describe("the banner picture", () => {
  const stored = "https://abc.supabase.co/storage/v1/object/public/site/careers/team.jpg";

  it("is drawn when it is in the site's picture storage, with its description", () => {
    const content = resolveCareersPage({ ...SAVED, imageUrl: stored, imageAlt: "The team" });
    expect(content.image).toEqual({ src: stored, alt: "The team" });
    expect(resolveCareersPage({ ...SAVED, imageUrl: stored }).image).toEqual({
      src: stored,
      alt: "",
    });
  });

  it("is left out when it is anywhere else, so a bad value never breaks the page", () => {
    for (const address of [
      "https://example.com/team.jpg",
      "http://abc.supabase.co/storage/v1/object/public/site/team.jpg",
      "https://abc.supabase.co/other/team.jpg",
      "/team.jpg",
      "javascript:alert(1)",
      "not an address",
    ]) {
      expect(resolveCareersPage({ ...SAVED, imageUrl: address }).image).toBeUndefined();
      expect(isCareersPictureAddress(address)).toBe(false);
    }
  });

  it("allows the local storage of the development database", () => {
    expect(
      isCareersPictureAddress("http://127.0.0.1:54321/storage/v1/object/public/site/team.jpg"),
    ).toBe(true);
  });
});

describe("the shape the admin saves (PR 2 reuses it)", () => {
  it("refuses an empty headline, too many points or steps, and a picture elsewhere", () => {
    expect(careersPageSchema.safeParse({ ...SAVED, headline: " " }).success).toBe(false);
    expect(
      careersPageSchema.safeParse({
        ...SAVED,
        howWeWork: {
          ...SAVED.howWeWork,
          points: Array.from({ length: CAREERS_PAGE_LIMITS.points + 1 }, () => ({
            title: "a",
            text: "b",
          })),
        },
      }).success,
    ).toBe(false);
    expect(
      careersPageSchema.safeParse({
        ...SAVED,
        howToApply: {
          ...SAVED.howToApply,
          steps: Array.from({ length: CAREERS_PAGE_LIMITS.steps + 1 }, () => ({
            title: "a",
            text: "b",
          })),
        },
      }).success,
    ).toBe(false);
    expect(
      careersPageSchema.safeParse({ ...SAVED, imageUrl: "https://example.com/a.jpg" }).success,
    ).toBe(false);
    expect(careersPageSchema.safeParse(SAVED).success).toBe(true);
  });

  it("allows a box to be empty, but not too long", () => {
    expect(careersPageSchema.safeParse({ ...SAVED, eyebrow: "", text: "" }).success).toBe(true);
    expect(
      careersPageSchema.safeParse({ ...SAVED, text: "a".repeat(CAREERS_PAGE_LIMITS.text + 1) })
        .success,
    ).toBe(false);
  });

  it("is read with every field optional, so a partial row never sinks the page", () => {
    expect(SITE_SETTING_SCHEMAS.careers_page.safeParse({}).success).toBe(true);
    expect(SITE_SETTING_SCHEMAS.careers_page.safeParse({ headline: "Hi" }).success).toBe(true);
  });
});

describe("reading the setting from site_settings", () => {
  it("shows the starting words when there is no row", () => {
    const settings = mergeSiteSettings([], log() as never);
    expect(resolveCareersPage(settings.careers_page).headline).toBe(
      "Help people find the right home.",
    );
  });

  it("uses a saved row", () => {
    const settings = mergeSiteSettings([{ key: "careers_page", value: SAVED }], log() as never);
    expect(resolveCareersPage(settings.careers_page).headline).toBe("Build homes with us");
  });

  it("falls back safely to the starting words when the stored value is damaged, and logs the key only", () => {
    const logger = log();
    for (const value of [
      { headline: 42 },
      { howWeWork: "nope" },
      { howToApply: { show: true, heading: "x", steps: [{ title: 1 }] } },
      { headline: "a".repeat(CAREERS_PAGE_LIMITS.headline + 1) },
      "a string",
      null,
      [],
    ]) {
      const settings = mergeSiteSettings([{ key: "careers_page", value }], logger as never);
      expect(resolveCareersPage(settings.careers_page).headline).toBe(
        "Help people find the right home.",
      );
    }
    expect(logger.warn).toHaveBeenCalledWith(expect.any(String), { settingKey: "careers_page" });
  });
});
