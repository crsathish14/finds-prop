import { describe, expect, it, vi, type Mock } from "vitest";
import type { Logger } from "@/server/logger";
import { SITE_DEFAULTS } from "../defaults";
import { mergeSiteSettings } from "../merge";

const log = () => ({ warn: vi.fn() }) as unknown as Logger & { warn: Mock };

describe("UT-site-merge: stored site content over the built-in defaults (BR-81)", () => {
  it("gives the defaults when the table is empty", () => {
    expect(mergeSiteSettings([], log())).toEqual(SITE_DEFAULTS);
  });

  it("lets a stored field replace the default and keeps the other defaults", () => {
    const merged = mergeSiteSettings(
      [{ key: "hero", value: { title: "A title", layout: "split" } }],
      log(),
    );
    expect(merged.hero).toEqual({ title: "A title", layout: "split" });
    expect(merged.homepage).toEqual(SITE_DEFAULTS.homepage);
  });

  it("accepts the Conversational layout (ADR-177)", () => {
    const merged = mergeSiteSettings(
      [{ key: "hero", value: { title: "A title", layout: "conversational" } }],
      log(),
    );
    expect(merged.hero).toEqual({ title: "A title", layout: "conversational" });
  });

  it("keeps the default for a field the stored value leaves out", () => {
    const merged = mergeSiteSettings([{ key: "hero", value: { title: "A title" } }], log());
    expect(merged.hero).toEqual({ title: "A title", layout: "search_desk" });
  });

  it("applies the homepage section toggles one by one (BR-82)", () => {
    const merged = mergeSiteSettings([{ key: "homepage", value: { showWhyUs: false } }], log());
    expect(merged.homepage).toEqual({ ...SITE_DEFAULTS.homepage, showWhyUs: false });
  });

  it("switches every content module on by default, and applies a stored switch (ADR-143)", () => {
    expect(mergeSiteSettings([], log()).content_modules).toEqual({
      blog: true,
      faq: true,
      careers: true,
    });
    const merged = mergeSiteSettings([{ key: "content_modules", value: { blog: false } }], log());
    expect(merged.content_modules).toEqual({ blog: false, faq: true, careers: true });
  });

  it("has no chosen developers by default, and reads a stored choice", () => {
    expect(mergeSiteSettings([], log()).top_developers).toEqual({ builderIds: [] });
    const id = "00000000-0000-4000-8000-000000000001";
    const merged = mergeSiteSettings(
      [{ key: "top_developers", value: { builderIds: [id] } }],
      log(),
    );
    expect(merged.top_developers).toEqual({ builderIds: [id] });
  });

  it("ignores a content module switch that is not a true or false", () => {
    const logger = log();
    const merged = mergeSiteSettings([{ key: "content_modules", value: { faq: "no" } }], logger);
    expect(merged.content_modules).toEqual(SITE_DEFAULTS.content_modules);
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });

  it("ignores a row that fails its schema, and logs the key but not the content", () => {
    const logger = log();
    const merged = mergeSiteSettings(
      [{ key: "hero", value: { layout: "diagonal", title: "secret content" } }],
      logger,
    );
    expect(merged.hero).toEqual(SITE_DEFAULTS.hero);
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain("secret content");
    expect(logger.warn.mock.calls[0]?.[1]).toEqual({ settingKey: "hero" });
  });

  it("accepts an address in the footer contact details", () => {
    const merged = mergeSiteSettings(
      [
        {
          key: "footer",
          value: { contact: { address: "1 Sample Road", phone: "+91 44 0000 0000" } },
        },
      ],
      log(),
    );
    expect(merged.footer.contact).toEqual({ address: "1 Sample Road", phone: "+91 44 0000 0000" });
  });

  it("keeps a saved empty list and a saved no-button apart from a header never saved (ADR-242)", () => {
    const never = mergeSiteSettings([], log()).header;
    expect(never.links).toBeUndefined();
    expect(never.cta).toBeUndefined();

    const cleared = mergeSiteSettings(
      [{ key: "header", value: { links: [], cta: null } }],
      log(),
    ).header;
    expect(cleared.links).toEqual([]);
    expect(cleared.cta).toBeNull();

    // A row that saved only a name still leaves the links and the button to the standard ones.
    const nameOnly = mergeSiteSettings([{ key: "header", value: { name: "Nest Finder" } }], log());
    expect(nameOnly.header).toEqual({ name: "Nest Finder" });
  });

  it("keeps a saved empty footer list and Company list apart from a footer never saved (ADR-242)", () => {
    const never = mergeSiteSettings([], log()).footer;
    expect(never.links).toBeUndefined();
    expect(never.companyLinks).toBeUndefined();

    const cleared = mergeSiteSettings(
      [{ key: "footer", value: { links: [], companyLinks: [] } }],
      log(),
    ).footer;
    expect(cleared.links).toEqual([]);
    expect(cleared.companyLinks).toEqual([]);

    // A footer saved before the Company column existed has no companyLinks, so the standard ones show.
    const older = mergeSiteSettings([{ key: "footer", value: { links: [] } }], log()).footer;
    expect(older.links).toEqual([]);
    expect(older.companyLinks).toBeUndefined();
  });

  it("does not let one merge change the built-in defaults", () => {
    mergeSiteSettings([{ key: "header", value: { links: [], cta: null } }], log());
    expect(SITE_DEFAULTS.header).toEqual({});
    expect(SITE_DEFAULTS.footer).toEqual({});
  });

  it("ignores a row that is not an object", () => {
    expect(mergeSiteSettings([{ key: "footer", value: "text" }], log()).footer).toEqual(
      SITE_DEFAULTS.footer,
    );
  });

  it("ignores keys the site does not know, including inherited names", () => {
    const logger = log();
    const merged = mergeSiteSettings(
      [
        { key: "sponsors", value: { anything: 1 } },
        { key: "__proto__", value: { polluted: true } },
        { key: "constructor", value: {} },
      ],
      logger,
    );
    expect(merged).toEqual(SITE_DEFAULTS);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("refuses a link that is not a path on this site or an https address", () => {
    const logger = log();
    for (const href of [
      "javascript:alert(1)",
      "//evil.example",
      "http://plain.example",
      "data:x",
    ]) {
      const merged = mergeSiteSettings(
        [{ key: "header", value: { links: [{ label: "Link", href }] } }],
        logger,
      );
      expect(merged.header).toEqual(SITE_DEFAULTS.header);
    }
    const accepted = mergeSiteSettings(
      [
        {
          key: "header",
          value: {
            links: [
              { label: "Inside", href: "/resale-and-rent" },
              { label: "Outside", href: "https://example.org/page" },
            ],
          },
        },
      ],
      logger,
    );
    expect(accepted.header.links).toHaveLength(2);
  });

  it("never changes the shared defaults", () => {
    const merged = mergeSiteSettings([{ key: "homepage", value: { showCta: false } }], log());
    merged.homepage.localities.push({ label: "Place", lat: 1, lng: 1, radiusKm: 1 });
    expect(SITE_DEFAULTS.homepage.showCta).toBe(true);
    expect(SITE_DEFAULTS.homepage.localities).toEqual([]);
  });
});

describe("UT-site-merge: the disclaimers (ADR-152)", () => {
  it("shows no disclaimer when nothing is saved", () => {
    expect(mergeSiteSettings([], log()).disclaimers).toEqual({});
  });

  it("uses a saved text and ignores a row that does not fit", () => {
    const merged = mergeSiteSettings([{ key: "disclaimers", value: { footer: "Hello" } }], log());
    expect(merged.disclaimers).toEqual({ footer: "Hello" });
    const bad = mergeSiteSettings([{ key: "disclaimers", value: { footer: 5 } }], log());
    expect(bad.disclaimers).toEqual({});
  });
});
