import { z } from "zod";
import { CAREERS_PAGE_LIMITS, isCareersPictureAddress } from "@/features/site";
import { SPONSORED_BUILDERS_MAX } from "@/lib/sponsored-builders";
import { HOME_SECTION_KEYS } from "@/lib/home-sections";
import { PROJECT_PRIME_AMOUNT_MAX } from "@/lib/project-prime";
import { dayNumber } from "@/lib/india-days";
import { endsBeforeStart } from "@/lib/promotion-dates";
import { TOP_DEVELOPERS_MAX } from "@/lib/top-developers";
import {
  CAREERS_PICTURE_BUCKET,
  CAREERS_PICTURE_FOLDER,
  FOOTER_ABOUT_MAX,
  FOOTER_ADDRESS_MAX,
  DISCLAIMER_MAX,
  FOOTER_COPYRIGHT_MAX,
  FOOTER_GROUPS_MAX,
  FOOTER_GROUP_HEADING_MAX,
  FOOTER_GROUP_LINKS_MAX,
  FOOTER_PAGE_LINKS_MAX,
  FOOTER_PHONE_MAX,
  HEADER_LINKS_MAX,
  HERO_EYEBROW_MAX,
  HERO_LAYOUTS,
  HERO_SUBTITLE_MAX,
  HERO_TITLE_MAX,
  LINK_LABEL_MAX,
  LINK_TARGET_MAX,
  LOCALITIES_MAX,
  LOCALITY_LABEL_MAX,
  LOCALITY_RADIUS_MAX_KM,
  PROJECT_FIELDS_MAX,
  PROJECT_FIELD_ID,
  PROJECT_FIELD_PROPERTY_TYPES,
  PROJECT_FIELD_HINT_MAX,
  PROJECT_FIELD_LABEL_MAX,
  SEARCH_LINKS_GROUPS_MAX,
  SEARCH_LINKS_LINKS_MAX,
  SEARCH_LINKS_NAME_MAX,
  SEARCH_LINKS_TABS_MAX,
  SEARCH_LINK_PAGE_KEYS,
  SITE_NAME_MAX,
} from "./constants";

/**
 * What the four Site content pages send (S7-T10, FR-ADM-10). A schema message is a key under `validation.*`; the
 * screen looks the words up (ADR-035). Nothing here says who is asking: the admin is the session. A box left empty
 * clears an optional field, so the default shows again (BR-81). The saved value is built from these in
 * `content-service.ts` and checked once more against the shapes the public side reads.
 */
export const tidy = (typed: unknown): unknown =>
  typeof typed === "string" ? typed.trim().replace(/[ \t]+/g, " ") : typed;

const isBlank = (typed: unknown): boolean =>
  typed === undefined || typed === null || (typeof typed === "string" && typed.trim() === "");

/** A blank box is "no value" (null); anything else goes on to the rule. */
const clearable = <T extends z.ZodType>(rule: T) =>
  z.preprocess((typed) => (isBlank(typed) ? null : typed), rule.nullable()).optional();

/** One plain line of text, trimmed. Too long says how long it may be. */
const text = (max: number) =>
  z.preprocess(
    tidy,
    z
      .string()
      .max(max)
      .regex(/^[^\p{C}]*$/u, { error: "validation.invalid" }),
  );

export const optionalLine = (max: number) => clearable(text(max));

export const requiredLine = (max: number) =>
  z.preprocess(
    tidy,
    z
      .string()
      .min(1, { error: "validation.required", abort: true })
      .max(max)
      .regex(/^[^\p{C}]*$/u, { error: "validation.invalid" }),
  );

/** Several lines (the footer's about text): the ends are trimmed and the lines kept. */
const optionalParagraph = (max: number) =>
  clearable(
    z.preprocess(
      (typed) => (typeof typed === "string" ? typed.trim() : typed),
      z.string().max(max),
    ),
  );

/**
 * Where a link goes: a page on this site (starting with one slash) or a full https address with something after the
 * slashes. Anything else, such as `javascript:`, `data:` or `//host`, is refused because these values end up in links
 * on every page.
 */
const LINK_TARGET = /^(\/(?![/\\])|https:\/\/[^\s\p{C}])[^\s\p{C}]*$/u;

const linkTarget = z.preprocess(
  tidy,
  z
    .string()
    .min(1, { error: "validation.required", abort: true })
    .max(LINK_TARGET_MAX, { error: "validation.linkTarget" })
    .regex(LINK_TARGET, { error: "validation.linkTarget" }),
);

const navigationLink = z.object({
  label: requiredLine(LINK_LABEL_MAX),
  href: linkTarget,
});

/** A social network's address: https only, or blank for "hidden". */
const httpsAddress = clearable(
  z.preprocess(
    tidy,
    z
      .string()
      .max(LINK_TARGET_MAX, { error: "validation.httpsAddress" })
      .regex(/^https:\/\/[^\s\p{C}]+$/u, { error: "validation.httpsAddress" }),
  ),
);

/** The header's button: both boxes empty means no button; one of them empty is a mistake. */
const optionalLink = z
  .preprocess((typed) => {
    if (typeof typed === "object" && typed !== null) {
      const { label, href } = typed as Record<string, unknown>;
      if (isBlank(label) && isBlank(href)) return null;
    }
    return typed;
  }, navigationLink.nullable())
  .optional();

export const headerInputSchema = z.object({
  name: optionalLine(SITE_NAME_MAX),
  links: z.array(navigationLink).max(HEADER_LINKS_MAX),
  cta: optionalLink,
});
export type HeaderInput = z.infer<typeof headerInputSchema>;

export const footerInputSchema = z.object({
  about: optionalParagraph(FOOTER_ABOUT_MAX),
  contact: z
    .object({
      address: optionalLine(FOOTER_ADDRESS_MAX),
      email: clearable(z.preprocess(tidy, z.email({ error: "validation.emailInvalid" }))),
      phone: optionalLine(FOOTER_PHONE_MAX),
    })
    .optional(),
  /** Saved groups replace the standard Explore and Company lists; an empty list shows none (ADR-242, ADR-267). */
  groups: z
    .array(
      z.object({
        heading: requiredLine(FOOTER_GROUP_HEADING_MAX),
        links: z.array(navigationLink).max(FOOTER_GROUP_LINKS_MAX),
      }),
    )
    .max(FOOTER_GROUPS_MAX)
    .default([]),
  /** One https address per network; a blank box hides the network. */
  social: z
    .object({
      facebook: httpsAddress,
      twitter: httpsAddress,
      linkedin: httpsAddress,
      youtube: httpsAddress,
      instagram: httpsAddress,
      whatsapp: httpsAddress,
    })
    .optional(),
  pageLinks: z.array(navigationLink).max(FOOTER_PAGE_LINKS_MAX).default([]),
  copyright: optionalLine(FOOTER_COPYRIGHT_MAX),
});
export type FooterInput = z.infer<typeof footerInputSchema>;

/**
 * The search link block (ADR-268): up to 4 tabs, each with up to 4 headings of up to 15 links, and the pages it shows
 * on. A tab has a name and a heading has a name; the links are checked like every link. A box left empty is a mistake
 * on that box; a tab or heading with no links is allowed (it is simply not shown).
 */
export const searchLinksInputSchema = z.object({
  pages: z.array(z.enum(SEARCH_LINK_PAGE_KEYS)).max(SEARCH_LINK_PAGE_KEYS.length),
  tabs: z
    .array(
      z.object({
        name: requiredLine(SEARCH_LINKS_NAME_MAX),
        groups: z
          .array(
            z.object({
              heading: requiredLine(SEARCH_LINKS_NAME_MAX),
              links: z.array(navigationLink).max(SEARCH_LINKS_LINKS_MAX),
            }),
          )
          .max(SEARCH_LINKS_GROUPS_MAX),
      }),
    )
    .max(SEARCH_LINKS_TABS_MAX),
});
export type SearchLinksInput = z.infer<typeof searchLinksInputSchema>;

/**
 * One disclaimer (ADR-152): plain text, up to a few short paragraphs. Line breaks are kept (a Windows line break counts
 * as one), every other control character is refused, and a blank box means "no disclaimer".
 */
const disclaimerText = clearable(
  z.preprocess(
    (typed) => (typeof typed === "string" ? typed.replace(/\r\n?/g, "\n").trim() : typed),
    z
      .string()
      .max(DISCLAIMER_MAX)
      .regex(/^(?:[^\p{C}]|\n)*$/u, { error: "validation.invalid" }),
  ),
);

export const disclaimersInputSchema = z.object({
  footer: disclaimerText,
  aiSearch: disclaimerText,
});
export type DisclaimersInput = z.infer<typeof disclaimersInputSchema>;

/**
 * The extra project form boxes (ADR-168). The whole list is saved at once, in the order the builder sees it. A label is
 * needed, a hint is optional, two boxes may not share a label (a builder could not tell them apart) or an id (the
 * answers are stored under it), and no more than ten are kept, on or off.
 */
const projectFieldInput = z.object({
  id: z.string().regex(PROJECT_FIELD_ID, { error: "validation.invalid" }),
  label: requiredLine(PROJECT_FIELD_LABEL_MAX),
  hint: optionalLine(PROJECT_FIELD_HINT_MAX),
  required: z.boolean(),
  appliesTo: z.array(z.enum(PROJECT_FIELD_PROPERTY_TYPES)),
  on: z.boolean(),
});

export const projectFieldsInputSchema = z
  .object({ fields: z.array(projectFieldInput).max(PROJECT_FIELDS_MAX) })
  .superRefine((value, context) => {
    const ids = new Set<string>();
    const labels = new Set<string>();
    value.fields.forEach((field, index) => {
      if (ids.has(field.id)) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "label"],
          message: "validation.invalid",
        });
      }
      ids.add(field.id);
      const same = field.label.toLowerCase();
      if (labels.has(same)) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "label"],
          message: "validation.duplicate",
        });
      }
      labels.add(same);
    });
  });
export type ProjectFieldsInput = z.infer<typeof projectFieldsInputSchema>;

export const heroInputSchema = z.object({
  eyebrow: optionalLine(HERO_EYEBROW_MAX),
  title: requiredLine(HERO_TITLE_MAX),
  subtitle: optionalLine(HERO_SUBTITLE_MAX),
  layout: z.enum(HERO_LAYOUTS, { error: "validation.invalid" }),
});
export type HeroInput = z.infer<typeof heroInputSchema>;

/** "13.0067", " 13.0067 " and 13.0067 are the same number; a blank box is missing, a word is not a number. */
const toNumber = (typed: unknown): unknown => {
  if (typeof typed !== "string") return typed;
  return typed.trim() === "" ? undefined : Number(typed.trim());
};

const numberError = (issue: { input?: unknown }): string =>
  issue.input === undefined ? "validation.required" : "validation.numberInvalid";

/** Six decimals is about a tenth of a metre, more than a search radius of kilometres needs. */
const coordinate = (limit: number) =>
  z
    .preprocess(
      toNumber,
      z
        .number({ error: numberError })
        .min(-limit, { error: "validation.invalid" })
        .max(limit, { error: "validation.invalid" }),
    )
    .transform((value) => Math.round(value * 1e6) / 1e6);

const localityRow = z.object({
  label: requiredLine(LOCALITY_LABEL_MAX),
  lat: coordinate(90),
  lng: coordinate(180),
  radiusKm: z.preprocess(
    toNumber,
    z
      .number({ error: numberError })
      .gt(0, { error: "validation.invalid" })
      .max(LOCALITY_RADIUS_MAX_KM, { error: "validation.invalid" }),
  ),
});

/** The section order: every home section exactly once (a save always sends the whole list). */
const sectionOrder = z
  .array(z.enum(HOME_SECTION_KEYS, { error: "validation.invalid" }))
  .length(HOME_SECTION_KEYS.length, { error: "validation.invalid" })
  .refine((keys) => new Set(keys).size === keys.length, { error: "validation.invalid" });

export const homepageInputSchema = z.object({
  showFeatured: z.boolean({ error: "validation.invalid" }),
  showProjectTypes: z.boolean({ error: "validation.invalid" }),
  showDiscovery: z.boolean({ error: "validation.invalid" }),
  showWhyUs: z.boolean({ error: "validation.invalid" }),
  showCta: z.boolean({ error: "validation.invalid" }),
  order: sectionOrder.optional(),
  localities: z
    .array(localityRow)
    .max(LOCALITIES_MAX)
    .superRefine((rows, context) => {
      const seen = new Set<string>();
      rows.forEach((row, index) => {
        const same = row.label.toLowerCase();
        if (seen.has(same)) {
          context.addIssue({
            code: "custom",
            message: "validation.localityLabelTaken",
            path: [index, "label"],
          });
        }
        seen.add(same);
      });
    }),
});
export type HomepageInput = z.infer<typeof homepageInputSchema>;

/**
 * The three switches of the content modules (ADR-143, FR-ADM-16): all three are sent together, so a save replaces the
 * whole setting and repeating it changes nothing more.
 */
export const contentModulesInputSchema = z.object({
  blog: z.boolean({ error: "validation.invalid" }),
  faq: z.boolean({ error: "validation.invalid" }),
  careers: z.boolean({ error: "validation.invalid" }),
});
export type ContentModulesInput = z.infer<typeof contentModulesInputSchema>;

/**
 * A promotion's first and last day as typed in two date boxes (ADR-210): an empty box is no day, anything else must be a
 * real calendar day, and the last day may not come before the first (the error sits on the end date's box).
 */
const promotionDay = z.preprocess(
  (typed) => (isBlank(typed) ? undefined : typed),
  z
    .string({ error: "validation.invalid" })
    .refine((day) => dayNumber(day) !== null, { error: "validation.invalid" })
    .optional(),
);
export const promotionDatesInput = z
  .object({ startsOn: promotionDay, endsOn: promotionDay })
  .superRefine((dates, context) => {
    if (endsBeforeStart(dates)) {
      context.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "validation.promotionDatesOrder",
      });
    }
  });
export type PromotionDatesInput = z.infer<typeof promotionDatesInput>;
const datesByIdInput = z.record(z.uuid({ error: "validation.invalid" }), promotionDatesInput);

/** The chosen developers of the home page, in order: at most 10, each once, each a real id. The whole list is sent. */
export const topDevelopersInputSchema = z.object({
  builderIds: z
    .array(z.uuid({ error: "validation.invalid" }))
    .max(TOP_DEVELOPERS_MAX, { error: "validation.invalid" })
    .refine((ids) => new Set(ids).size === ids.length, { error: "validation.invalid" }),
  /** Each chosen developer's first and last day (ADR-210), by id; none means it runs until removed. */
  dates: datesByIdInput.optional(),
});
export type TopDevelopersInput = z.infer<typeof topDevelopersInputSchema>;

/**
 * One Prime amount as typed (ADR-208): an empty box is null (no project priced that way is Prime), otherwise a whole
 * number of rupees from 1 to twelve digits. Commas and spaces between the digits are allowed and dropped.
 */
const primeAmountInput = z.preprocess(
  (typed) => {
    if (isBlank(typed)) return null;
    if (typeof typed !== "string") return typed;
    const digits = typed.replace(/[,\s]/g, "");
    return /^\d+$/.test(digits) ? Number(digits) : typed;
  },
  z
    .int({ error: "validation.wholeRupees" })
    .min(1, { error: "validation.wholeRupees" })
    .max(PROJECT_PRIME_AMOUNT_MAX, { error: "validation.wholeRupees" })
    .nullable(),
);

/** The four Prime project amounts (ADR-208). All four are sent; an empty one is saved as null. */
export const projectPrimeInputSchema = z.object({
  ratePerSqft: primeAmountInput,
  totalPrice: primeAmountInput,
  rentPerMonth: primeAmountInput,
  rentPerSqftMonth: primeAmountInput,
});
export type ProjectPrimeInput = z.infer<typeof projectPrimeInputSchema>;

/** One sponsored slot's builders and agents: at most 10, each once, each a real id. */
const sponsoredList = z
  .array(z.uuid({ error: "validation.invalid" }))
  .max(SPONSORED_BUILDERS_MAX, { error: "validation.invalid" })
  .refine((ids) => new Set(ids).size === ids.length, { error: "validation.invalid" });

/** The builders and agents picked for the Featured card and the Developer Spotlight (ADR-191). Both lists are sent. */
export const sponsoredBuildersInputSchema = z.object({
  featured: sponsoredList,
  spotlight: sponsoredList,
  /** Each pick's first and last day in that slot (ADR-210), by id. */
  featuredDates: datesByIdInput.optional(),
  spotlightDates: datesByIdInput.optional(),
});
export type SponsoredBuildersInput = z.infer<typeof sponsoredBuildersInputSchema>;

/**
 * What the Careers page content form sends (WEB-BL-022, ADR-273). The same limits as `careersPageSchema` (the shape the
 * public page reads), with the words of the screen: a box is a plain line (a new line becomes a space), an empty box is
 * allowed (the page does not draw it), the headline is needed, and a picture is one of this site's own, kept in the
 * `careers/` folder of the picture bucket, with its description. The saved value is built in `content-service.ts`.
 */
const CAREERS_PICTURE_PATH = `/storage/v1/object/public/${CAREERS_PICTURE_BUCKET}/${CAREERS_PICTURE_FOLDER}`;

/** A line or a short paragraph typed in a box: line breaks become spaces, then it is tidied like any line. */
const careersWords = (max: number) =>
  z.preprocess(
    (typed) => (typeof typed === "string" ? typed.replace(/\s*[\r\n]+\s*/g, " ") : typed),
    text(max),
  );

const careersItemInput = z.object({
  title: careersWords(CAREERS_PAGE_LIMITS.itemTitle),
  text: careersWords(CAREERS_PAGE_LIMITS.itemText),
});

const careersPicture = z.preprocess(
  tidy,
  z
    .string()
    .max(CAREERS_PAGE_LIMITS.imageUrl, { error: "validation.careersPicture" })
    .refine(
      (value) =>
        value === "" ||
        (isCareersPictureAddress(value) &&
          new URL(value).pathname.startsWith(CAREERS_PICTURE_PATH)),
      { error: "validation.careersPicture" },
    ),
);

export const careersPageInputSchema = z
  .object({
    eyebrow: careersWords(CAREERS_PAGE_LIMITS.eyebrow),
    headline: z.preprocess(
      (typed) => (typeof typed === "string" ? typed.replace(/\s*[\r\n]+\s*/g, " ") : typed),
      requiredLine(CAREERS_PAGE_LIMITS.headline),
    ),
    emphasis: careersWords(CAREERS_PAGE_LIMITS.emphasis),
    text: careersWords(CAREERS_PAGE_LIMITS.text),
    buttonLabel: careersWords(CAREERS_PAGE_LIMITS.buttonLabel),
    imageUrl: careersPicture,
    imageAlt: careersWords(CAREERS_PAGE_LIMITS.imageAlt),
    howWeWork: z.object({
      show: z.boolean(),
      heading: careersWords(CAREERS_PAGE_LIMITS.sectionHeading),
      points: z.array(careersItemInput).max(CAREERS_PAGE_LIMITS.points),
    }),
    openJobsHeading: careersWords(CAREERS_PAGE_LIMITS.openJobsHeading),
    howToApply: z.object({
      show: z.boolean(),
      heading: careersWords(CAREERS_PAGE_LIMITS.sectionHeading),
      steps: z.array(careersItemInput).max(CAREERS_PAGE_LIMITS.steps),
    }),
    metaTitle: careersWords(CAREERS_PAGE_LIMITS.metaTitle),
    metaDescription: careersWords(CAREERS_PAGE_LIMITS.metaDescription),
  })
  .superRefine((value, context) => {
    // A picture needs a description for screen readers (the banner drops a picture it cannot describe in the admin's eyes).
    if (value.imageUrl !== "" && value.imageAlt === "") {
      context.addIssue({ code: "custom", path: ["imageAlt"], message: "validation.required" });
    }
  });
export type CareersPageInput = z.infer<typeof careersPageInputSchema>;
