import { describe, expect, it } from "vitest";
import {
  CAREERS_PAGE_LIMITS,
  CAREERS_PAGE_STARTING_WORDS,
  careersPageSchema,
  isCareersPictureAddress,
  resolveCareersPage,
} from "@/features/site";
import { ActionError } from "@/server/actions/normalise-error";
import {
  careersFormOf,
  careersPayloadOf,
  careersPicturePathFor,
  careersPicturePathOf,
  careersPreviewOf,
  careersProblemsOf,
  emphasisMissing,
  isCareersPictureType,
} from "../careers-form";
import { careersPageValue, saveCareersPageContent, type ContentStore } from "../content-service";
import { CAREERS_PICTURE_BUCKET, CAREERS_PICTURE_MAX_KB, EDITABLE_SETTINGS } from "../constants";
import { SPONSOR_IMAGE_BUCKET } from "../constants";
import { careersPageInputSchema } from "../schemas";

const PICTURE = "https://example.supabase.co/storage/v1/object/public/site-assets/careers/one.webp";

function fakeStore() {
  const writes: { key: string; value: Record<string, unknown> }[] = [];
  const store: ContentStore = {
    write: (key, value) => {
      writes.push({ key, value });
      return Promise.resolve();
    },
    readBounds: () => Promise.reject(new Error("not needed")),
  };
  return { store, writes };
}

/** What a form sends for the starting words. */
const starting = () =>
  careersPayloadOf(careersFormOf(undefined, CAREERS_PAGE_STARTING_WORDS).values);

const typed = (patch: Record<string, unknown> = {}) => ({ ...starting(), ...patch });

describe("UT-careers-content-schema: what the Careers page form may send (WEB-BL-022)", () => {
  it("accepts the starting words as the form sends them", () => {
    expect(careersPageInputSchema.safeParse(starting()).success).toBe(true);
  });

  it("holds the same limits as the shape the public page reads, and the bucket's size cap", () => {
    expect(CAREERS_PAGE_LIMITS.buttonLabel).toBe(24);
    expect(CAREERS_PICTURE_BUCKET).toBe(SPONSOR_IMAGE_BUCKET);
    // The bucket refuses anything over 512 KB; the screen asks for less, so a passing picture always fits.
    expect(CAREERS_PICTURE_MAX_KB).toBeLessThan(512);
    expect(EDITABLE_SETTINGS).toContain("careers_page");
  });

  it("needs a headline, however many spaces are typed", () => {
    const result = careersPageInputSchema.safeParse(typed({ headline: "   " }));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["headline"]);
    expect(result.error?.issues[0]?.message).toBe("validation.required");
  });

  it("allows every other box to be empty", () => {
    const result = careersPageInputSchema.safeParse(
      typed({
        eyebrow: "",
        emphasis: "",
        text: "",
        buttonLabel: "",
        openJobsHeading: "",
        metaTitle: "",
        metaDescription: "",
        howWeWork: { show: false, heading: "", points: [] },
        howToApply: { show: false, heading: "", steps: [] },
      }),
    );
    expect(result.success).toBe(true);
  });

  it.each([
    ["eyebrow", CAREERS_PAGE_LIMITS.eyebrow],
    ["headline", CAREERS_PAGE_LIMITS.headline],
    ["emphasis", CAREERS_PAGE_LIMITS.emphasis],
    ["text", CAREERS_PAGE_LIMITS.text],
    ["buttonLabel", CAREERS_PAGE_LIMITS.buttonLabel],
    ["imageAlt", CAREERS_PAGE_LIMITS.imageAlt],
    ["openJobsHeading", CAREERS_PAGE_LIMITS.openJobsHeading],
    ["metaTitle", CAREERS_PAGE_LIMITS.metaTitle],
    ["metaDescription", CAREERS_PAGE_LIMITS.metaDescription],
  ] as const)("refuses a %s of %i characters plus one", (name, limit) => {
    expect(careersPageInputSchema.safeParse(typed({ [name]: "a".repeat(limit) })).success).toBe(
      true,
    );
    const result = careersPageInputSchema.safeParse(typed({ [name]: "a".repeat(limit + 1) }));
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual([name]);
  });

  it("limits the button words to 24 characters", () => {
    expect(careersPageInputSchema.safeParse(typed({ buttonLabel: "a".repeat(24) })).success).toBe(
      true,
    );
    expect(careersPageInputSchema.safeParse(typed({ buttonLabel: "a".repeat(25) })).success).toBe(
      false,
    );
  });

  it("limits the points to 6 and the steps to 5, and each title and text", () => {
    const item = { title: "A title", text: "A text." };
    const six = Array.from({ length: 6 }, () => item);
    const five = Array.from({ length: 5 }, () => item);
    expect(
      careersPageInputSchema.safeParse(
        typed({
          howWeWork: { show: true, heading: "H", points: six },
          howToApply: { show: true, heading: "H", steps: five },
        }),
      ).success,
    ).toBe(true);
    expect(
      careersPageInputSchema.safeParse(
        typed({ howWeWork: { show: true, heading: "H", points: [...six, item] } }),
      ).success,
    ).toBe(false);
    expect(
      careersPageInputSchema.safeParse(
        typed({ howToApply: { show: true, heading: "H", steps: [...five, item] } }),
      ).success,
    ).toBe(false);
    const long = careersPageInputSchema.safeParse(
      typed({
        howWeWork: {
          show: true,
          heading: "H",
          points: [{ title: "a".repeat(81), text: "b".repeat(301) }],
        },
      }),
    );
    expect(long.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "howWeWork.points.0.title",
      "howWeWork.points.0.text",
    ]);
  });

  it("turns a line break into a space and tidies the spaces, as for every site box", () => {
    const parsed = careersPageInputSchema.parse(
      typed({ text: "  One  line\nand   another \r\n here  ", eyebrow: "\n" }),
    );
    expect(parsed.text).toBe("One line and another here");
    expect(parsed.eyebrow).toBe("");
  });

  it("refuses a control character", () => {
    expect(careersPageInputSchema.safeParse(typed({ eyebrow: "bad\u0007bell" })).success).toBe(
      false,
    );
  });

  describe("the picture", () => {
    it("takes an address in this site's Careers folder, with a description", () => {
      expect(
        careersPageInputSchema.safeParse(typed({ imageUrl: PICTURE, imageAlt: "The team" }))
          .success,
      ).toBe(true);
      expect(
        careersPageInputSchema.safeParse(
          typed({
            imageUrl: "http://127.0.0.1:54321/storage/v1/object/public/site-assets/careers/a.png",
            imageAlt: "The team",
          }),
        ).success,
      ).toBe(true);
    });

    it("needs a description whenever there is a picture, and names the description box", () => {
      const result = careersPageInputSchema.safeParse(typed({ imageUrl: PICTURE, imageAlt: " " }));
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({
        path: ["imageAlt"],
        message: "validation.required",
      });
    });

    it.each([
      ["another host", "https://example.com/storage/v1/object/public/site-assets/careers/a.webp"],
      ["a script address", "javascript:alert(1)"],
      [
        "a plain http host",
        "http://example.supabase.co/storage/v1/object/public/site-assets/careers/a.webp",
      ],
      [
        "another bucket",
        "https://example.supabase.co/storage/v1/object/public/project-media/careers/a.webp",
      ],
      [
        "another folder of the same bucket",
        "https://example.supabase.co/storage/v1/object/public/site-assets/sponsors/a.webp",
      ],
      [
        "the Blog folder, which the hourly clean-up sweeps",
        "https://example.supabase.co/storage/v1/object/public/site-assets/blog/a.webp",
      ],
      [
        "a private path",
        "https://example.supabase.co/storage/v1/object/sign/site-assets/careers/a.webp",
      ],
      ["no address at all, only words", "a picture of people"],
    ])("refuses %s", (_name, address) => {
      const result = careersPageInputSchema.safeParse(
        typed({ imageUrl: address, imageAlt: "The team" }),
      );
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]).toMatchObject({
        path: ["imageUrl"],
        message: "validation.careersPicture",
      });
    });
  });
});

describe("UT-careers-content-service: what is stored (WEB-BL-022)", () => {
  it("stores the whole setting, in the shape the public page reads", async () => {
    const { store, writes } = fakeStore();
    const input = careersPageInputSchema.parse(typed({ imageUrl: PICTURE, imageAlt: "The team" }));
    expect(await saveCareersPageContent(store, input)).toEqual({ key: "careers_page" });
    expect(writes).toHaveLength(1);
    expect(writes[0]?.key).toBe("careers_page");
    const value = writes[0]?.value;
    expect(careersPageSchema.safeParse(value).success).toBe(true);
    expect(value).toMatchObject({
      headline: "Help people find the right home.",
      imageUrl: PICTURE,
      imageAlt: "The team",
    });
    expect(Object.keys(value ?? {}).sort()).toEqual(Object.keys(careersPageSchema.shape).sort());
  });

  it("keeps the order of the points and the steps as given", () => {
    const parsed = careersPageInputSchema.parse(
      typed({
        howWeWork: {
          show: true,
          heading: "How",
          points: [
            { title: "Third", text: "" },
            { title: "First", text: "" },
            { title: "Second", text: "" },
          ],
        },
        howToApply: {
          show: true,
          heading: "Apply",
          steps: [
            { title: "B", text: "" },
            { title: "A", text: "" },
          ],
        },
      }),
    );
    const value = careersPageValue(parsed) as {
      howWeWork: { points: { title: string }[] };
      howToApply: { steps: { title: string }[] };
    };
    expect(value.howWeWork.points.map((point) => point.title)).toEqual([
      "Third",
      "First",
      "Second",
    ]);
    expect(value.howToApply.steps.map((step) => step.title)).toEqual(["B", "A"]);
  });

  it("leaves out a point or a step with nothing in it, and stores a hidden section as hidden", () => {
    const parsed = careersPageInputSchema.parse(
      typed({
        howWeWork: {
          show: false,
          heading: "",
          points: [
            { title: "", text: "" },
            { title: "", text: "Only a text." },
          ],
        },
        howToApply: { show: true, heading: "Apply", steps: [{ title: " ", text: " " }] },
      }),
    );
    const value = careersPageValue(parsed) as {
      howWeWork: { show: boolean; points: unknown[] };
      howToApply: { steps: unknown[] };
    };
    expect(value.howWeWork.show).toBe(false);
    expect(value.howWeWork.points).toEqual([{ title: "", text: "Only a text." }]);
    expect(value.howToApply.steps).toEqual([]);
  });

  it("is drawn by the public page as the admin typed it: an empty box and a hidden section are not shown, nothing falls back to the starting words", () => {
    const parsed = careersPageInputSchema.parse(
      typed({
        eyebrow: "",
        text: "",
        buttonLabel: "",
        howWeWork: { show: false, heading: "Hidden", points: [{ title: "Hidden", text: "" }] },
        howToApply: { show: true, heading: "", steps: [] },
      }),
    );
    const page = resolveCareersPage(careersPageValue(parsed) as never);
    expect(page.headline).toBe("Help people find the right home.");
    expect(page.eyebrow).toBeUndefined();
    expect(page.text).toBeUndefined();
    expect(page.buttonLabel).toBeUndefined();
    expect(page.howWeWork).toBeUndefined();
    expect(page.howToApply).toBeUndefined();
  });

  it("writes nothing when the value does not match the shape the page reads", async () => {
    const { store, writes } = fakeStore();
    const input = careersPageInputSchema.parse(typed());
    await expect(
      Promise.resolve().then(() => saveCareersPageContent(store, { ...input, headline: "" })),
    ).rejects.toBeInstanceOf(ActionError);
    expect(writes).toEqual([]);
  });
});

describe("UT-careers-form: what the form does with its values (WEB-BL-022)", () => {
  it("opens with the starting words when nothing is saved, and says so", () => {
    for (const nothing of [undefined, {}, { headline: "  " }]) {
      const { values, saved } = careersFormOf(nothing, CAREERS_PAGE_STARTING_WORDS);
      expect(saved).toBe(false);
      expect(values.headline).toBe("Help people find the right home.");
      expect(values.points).toHaveLength(4);
      expect(values.steps).toHaveLength(3);
      expect(values.showHowWeWork).toBe(true);
    }
  });

  it("opens with what is saved, whole: an empty box stays empty and a missing section stays hidden", () => {
    const { values, saved } = careersFormOf(
      { headline: "Our headline", text: "", howToApply: { show: true, heading: "Go", steps: [] } },
      CAREERS_PAGE_STARTING_WORDS,
    );
    expect(saved).toBe(true);
    expect(values).toMatchObject({
      headline: "Our headline",
      eyebrow: "",
      text: "",
      showHowWeWork: false,
      points: [],
      showHowToApply: true,
      howToApplyHeading: "Go",
      steps: [],
    });
  });

  it("gives the rows ids that do not change between the server and the browser", () => {
    const first = careersFormOf(undefined, CAREERS_PAGE_STARTING_WORDS).values;
    const second = careersFormOf(undefined, CAREERS_PAGE_STARTING_WORDS).values;
    expect(first.points.map((row) => row.id)).toEqual(second.points.map((row) => row.id));
    expect(new Set(first.points.map((row) => row.id)).size).toBe(first.points.length);
  });

  it("sends every box and the lists without their row ids", () => {
    const payload = starting() as { howWeWork: { points: Record<string, string>[] } };
    expect(payload.howWeWork.points[0]).toEqual({
      title: "Start with the buyer",
      text: CAREERS_PAGE_STARTING_WORDS.howWeWork.points[0]?.text,
    });
  });

  it("starts with titles that end without a full stop, and a headline that keeps its own", () => {
    const { headline, howWeWork, howToApply } = CAREERS_PAGE_STARTING_WORDS;
    expect(headline.endsWith(".")).toBe(true);
    for (const item of [...howWeWork.points, ...howToApply.steps]) {
      expect(item.title.endsWith(".")).toBe(false);
    }
  });

  it("puts the server's problems on the boxes and on the rows that have them", () => {
    const { values } = careersFormOf(undefined, CAREERS_PAGE_STARTING_WORDS);
    const found = careersProblemsOf(
      {
        headline: "Needed",
        "howWeWork.heading": "Too long",
        imageAlt: "Needed too",
        "howWeWork.points.1.title": "Point problem",
        "howToApply.steps.2.text": "Step problem",
        "howWeWork.points.99.title": "A row that is not there",
      },
      values,
    );
    expect(found.fields).toEqual({
      headline: "Needed",
      howWeWorkHeading: "Too long",
      imageAlt: "Needed too",
    });
    expect(found.points).toEqual({ [values.points[1]?.id ?? ""]: { title: "Point problem" } });
    expect(found.steps).toEqual({ [values.steps[2]?.id ?? ""]: { text: "Step problem" } });
  });

  it("says when the words to colour are not in the headline", () => {
    expect(emphasisMissing("Help people find the right home.", "right home")).toBe(false);
    expect(emphasisMissing("Help people find the right home.", "  right   home ")).toBe(false);
    expect(emphasisMissing("Help people find the right home.", "dream")).toBe(true);
    expect(emphasisMissing("Help people find the right home.", "Right home")).toBe(true);
    expect(emphasisMissing("Help people", "")).toBe(false);
  });

  it("draws the preview by the same rules as the public page", () => {
    const cases = [
      CAREERS_PAGE_STARTING_WORDS,
      {
        ...CAREERS_PAGE_STARTING_WORDS,
        eyebrow: " ",
        text: "",
        imageUrl: PICTURE,
        imageAlt: "The team",
        howWeWork: { show: false, heading: "Hidden", points: [{ title: "x", text: "y" }] },
        howToApply: { show: true, heading: "", steps: [{ title: "", text: "" }] },
        openJobsHeading: "",
      },
    ];
    for (const settings of cases) {
      const { values } = careersFormOf(settings, CAREERS_PAGE_STARTING_WORDS);
      const preview = careersPreviewOf(values, "Your headline");
      // The search result words are not drawn on the page itself, so the preview leaves them out.
      const page = { ...resolveCareersPage(settings) } as Partial<
        ReturnType<typeof resolveCareersPage>
      >;
      delete page.metaTitle;
      delete page.metaDescription;
      expect(preview).toEqual(page);
    }
  });

  it("stands in for an empty headline in the preview", () => {
    const { values } = careersFormOf(undefined, CAREERS_PAGE_STARTING_WORDS);
    expect(careersPreviewOf({ ...values, headline: "  " }, "Your headline").headline).toBe(
      "Your headline",
    );
  });
});

describe("UT-careers-picture: names and addresses (WEB-BL-022)", () => {
  it("stores a picture under the Careers folder, with the ending of its kind", () => {
    expect(careersPicturePathFor({ type: "image/webp" }, "abc")).toBe("careers/abc.webp");
    expect(careersPicturePathFor({ type: "image/png" }, "abc")).toBe("careers/abc.png");
    expect(careersPicturePathFor({ type: "image/jpeg" }, "abc")).toBe("careers/abc.jpg");
  });

  it("never uses the Blog folder, which the hourly clean-up sweeps", () => {
    expect(careersPicturePathFor({ type: "image/webp" }, "abc").startsWith("blog/")).toBe(false);
  });

  it("takes the kinds the bucket takes and no others", () => {
    expect(["image/webp", "image/jpeg", "image/png"].every(isCareersPictureType)).toBe(true);
    expect(["image/svg+xml", "image/gif", "application/pdf", ""].some(isCareersPictureType)).toBe(
      false,
    );
  });

  it("finds the stored file a saved address points to, and only in the Careers folder", () => {
    expect(careersPicturePathOf(PICTURE)).toBe("careers/one.webp");
    expect(
      careersPicturePathOf(
        "http://127.0.0.1:54321/storage/v1/object/public/site-assets/careers/two%20x.png",
      ),
    ).toBe("careers/two x.png");
    expect(
      careersPicturePathOf(
        "https://example.supabase.co/storage/v1/object/public/site-assets/sponsors/a/one.webp",
      ),
    ).toBeNull();
    expect(
      careersPicturePathOf(
        "https://example.supabase.co/storage/v1/object/public/site-assets/careers/a/b.webp",
      ),
    ).toBeNull();
    expect(careersPicturePathOf("not an address")).toBeNull();
    expect(careersPicturePathOf("")).toBeNull();
  });

  it("makes an address the public page accepts", () => {
    expect(isCareersPictureAddress(PICTURE)).toBe(true);
  });
});
