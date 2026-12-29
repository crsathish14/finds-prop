import type { CareersPageSettings, SiteSettings } from "@/features/site";
import { CAREERS_PICTURE_BUCKET, CAREERS_PICTURE_FOLDER, CAREERS_PICTURE_TYPES } from "./constants";
import type { Problems } from "./form";

/**
 * What the Careers page content form does with its values, kept apart from the screen so it can be tested on its own
 * (WEB-BL-022, ADR-273): where the boxes start (what is saved, or the starting words when nothing is), the payload a
 * save sends, the server's problems put on the boxes they belong to, the check that the words to colour are in the
 * headline, the small preview, and the names of picture files. Pure: no server code, so a client island may import it.
 *
 * The page the visitors see is drawn from the saved setting by `resolveCareersPage` (features/site): a box left empty and
 * a hidden section are not drawn. The preview here follows the same rules, and a test holds the two together.
 */

/** The longest each box may be: the page gives the public side's own limits (`CAREERS_PAGE_LIMITS`). */
export interface CareersLimits {
  eyebrow: number;
  headline: number;
  emphasis: number;
  text: number;
  buttonLabel: number;
  imageAlt: number;
  sectionHeading: number;
  itemTitle: number;
  itemText: number;
  points: number;
  steps: number;
  openJobsHeading: number;
  metaTitle: number;
  metaDescription: number;
}

/** A point or step in its list: the id is the page's own, never shown or saved. */
export interface CareersItemRow {
  id: string;
  title: string;
  text: string;
}

export interface CareersFormValues {
  eyebrow: string;
  headline: string;
  emphasis: string;
  text: string;
  buttonLabel: string;
  /** The address of the banner picture, or empty for the teal arch panel. */
  imageUrl: string;
  imageAlt: string;
  showHowWeWork: boolean;
  howWeWorkHeading: string;
  points: CareersItemRow[];
  openJobsHeading: string;
  showHowToApply: boolean;
  howToApplyHeading: string;
  steps: CareersItemRow[];
  metaTitle: string;
  metaDescription: string;
}

type Stored = SiteSettings["careers_page"] | undefined;

const rowsOf = (
  prefix: string,
  items: readonly { title?: string | undefined; text?: string | undefined }[] | undefined,
): CareersItemRow[] =>
  (items ?? []).map((item, index) => ({
    id: `${prefix}-${index + 1}`,
    title: item.title ?? "",
    text: item.text ?? "",
  }));

/**
 * Where the boxes start. A saved page (one with a headline, the same test the public page uses) is shown as saved: a
 * missing box is empty and a missing section is hidden, exactly as the public page treats it. With nothing saved the
 * boxes start with the starting words, which are what visitors see today. `saved` says which of the two it was.
 */
export function careersFormOf(
  stored: Stored,
  starting: CareersPageSettings,
): { values: CareersFormValues; saved: boolean } {
  const saved = stored !== undefined && (stored.headline ?? "").trim() !== "";
  const source: Stored = saved ? stored : starting;
  return {
    saved,
    values: {
      eyebrow: source?.eyebrow ?? "",
      headline: source?.headline ?? "",
      emphasis: source?.emphasis ?? "",
      text: source?.text ?? "",
      buttonLabel: source?.buttonLabel ?? "",
      imageUrl: source?.imageUrl ?? "",
      imageAlt: source?.imageAlt ?? "",
      showHowWeWork: source?.howWeWork?.show === true,
      howWeWorkHeading: source?.howWeWork?.heading ?? "",
      points: rowsOf("careers-point", source?.howWeWork?.points),
      openJobsHeading: source?.openJobsHeading ?? "",
      showHowToApply: source?.howToApply?.show === true,
      howToApplyHeading: source?.howToApply?.heading ?? "",
      steps: rowsOf("careers-step", source?.howToApply?.steps),
      metaTitle: source?.metaTitle ?? "",
      metaDescription: source?.metaDescription ?? "",
    },
  };
}

const itemsOf = (rows: readonly CareersItemRow[]) =>
  rows.map((row) => ({ title: row.title, text: row.text }));

/** What the save action is sent: every box, the lists without their row ids. The server tidies and checks it. */
export function careersPayloadOf(values: CareersFormValues): Record<string, unknown> {
  return {
    eyebrow: values.eyebrow,
    headline: values.headline,
    emphasis: values.emphasis,
    text: values.text,
    buttonLabel: values.buttonLabel,
    imageUrl: values.imageUrl,
    imageAlt: values.imageAlt,
    howWeWork: {
      show: values.showHowWeWork,
      heading: values.howWeWorkHeading,
      points: itemsOf(values.points),
    },
    openJobsHeading: values.openJobsHeading,
    howToApply: {
      show: values.showHowToApply,
      heading: values.howToApplyHeading,
      steps: itemsOf(values.steps),
    },
    metaTitle: values.metaTitle,
    metaDescription: values.metaDescription,
  };
}

/** The boxes that hold one plain value. */
export type CareersField =
  | "eyebrow"
  | "headline"
  | "emphasis"
  | "text"
  | "buttonLabel"
  | "imageAlt"
  | "imageUrl"
  | "howWeWorkHeading"
  | "openJobsHeading"
  | "howToApplyHeading"
  | "metaTitle"
  | "metaDescription";

export type CareersItemProblems = Record<string, { title?: string; text?: string }>;

export interface CareersProblems {
  fields: Partial<Record<CareersField, string>>;
  points: CareersItemProblems;
  steps: CareersItemProblems;
}

const FIELD_OF_PATH: Readonly<Record<string, CareersField>> = {
  eyebrow: "eyebrow",
  headline: "headline",
  emphasis: "emphasis",
  text: "text",
  buttonLabel: "buttonLabel",
  imageUrl: "imageUrl",
  imageAlt: "imageAlt",
  "howWeWork.heading": "howWeWorkHeading",
  openJobsHeading: "openJobsHeading",
  "howToApply.heading": "howToApplyHeading",
  metaTitle: "metaTitle",
  metaDescription: "metaDescription",
};

function itemProblemsOf(
  list: "points" | "steps",
  problems: Problems,
  rows: readonly { id: string }[],
): CareersItemProblems {
  const section = list === "points" ? "howWeWork" : "howToApply";
  const pattern = new RegExp(`^${section}\\.${list}\\.(\\d+)\\.(title|text)$`);
  const found: CareersItemProblems = {};
  for (const [path, message] of Object.entries(problems)) {
    const match = pattern.exec(path);
    const place = match?.[1];
    const box = match?.[2];
    const row = place === undefined ? undefined : rows[Number(place)];
    if (!row || (box !== "title" && box !== "text")) continue;
    found[row.id] = { ...found[row.id], [box]: message };
  }
  return found;
}

/** The server's problems, by field path, put on the boxes (the lists by the id of the row that has the problem). */
export function careersProblemsOf(problems: Problems, values: CareersFormValues): CareersProblems {
  const fields: Partial<Record<CareersField, string>> = {};
  for (const [path, message] of Object.entries(problems)) {
    const field = FIELD_OF_PATH[path];
    if (field !== undefined) fields[field] = message;
  }
  return {
    fields,
    points: itemProblemsOf("points", problems, values.points),
    steps: itemProblemsOf("steps", problems, values.steps),
  };
}

/** A line as the server keeps it: ends trimmed and runs of spaces made one. */
const tidyLine = (typed: string): string => typed.trim().replace(/[ \t]+/g, " ");

/**
 * True when words to colour are typed but are not part of the headline, so the headline would show plain. Compared the way
 * the page compares them (the saved, tidied words; capitals matter).
 */
export function emphasisMissing(headline: string, emphasis: string): boolean {
  const words = tidyLine(emphasis);
  return words !== "" && !tidyLine(headline).includes(words);
}

/** What the small preview draws: only what the public page would draw. */
export interface CareersPreview {
  eyebrow?: string;
  headline: string;
  emphasis?: string;
  text?: string;
  buttonLabel?: string;
  image?: { src: string; alt: string };
  howWeWork?: { heading?: string; points: { title?: string; text?: string }[] };
  openJobsHeading?: string;
  howToApply?: { heading?: string; steps: { title?: string; text?: string }[] };
}

const filled = (typed: string): string | undefined => {
  const kept = tidyLine(typed);
  return kept === "" ? undefined : kept;
};

function previewItems(rows: readonly CareersItemRow[]): { title?: string; text?: string }[] {
  const kept: { title?: string; text?: string }[] = [];
  for (const row of rows) {
    const title = filled(row.title);
    const text = filled(row.text);
    if (title === undefined && text === undefined) continue;
    kept.push({
      ...(title === undefined ? {} : { title }),
      ...(text === undefined ? {} : { text }),
    });
  }
  return kept;
}

/**
 * The preview of the typed values, by the same rules as the public page: an empty box is left out, a hidden or empty
 * section is left out. `emptyHeadline` stands in while the headline box is empty (the save refuses an empty one).
 */
export function careersPreviewOf(values: CareersFormValues, emptyHeadline: string): CareersPreview {
  const points = previewItems(values.points);
  const steps = previewItems(values.steps);
  const eyebrow = filled(values.eyebrow);
  const emphasis = filled(values.emphasis);
  const text = filled(values.text);
  const buttonLabel = filled(values.buttonLabel);
  const imageUrl = filled(values.imageUrl);
  const pointsHeading = filled(values.howWeWorkHeading);
  const stepsHeading = filled(values.howToApplyHeading);
  const openJobsHeading = filled(values.openJobsHeading);
  return {
    headline: filled(values.headline) ?? emptyHeadline,
    ...(eyebrow === undefined ? {} : { eyebrow }),
    ...(emphasis === undefined ? {} : { emphasis }),
    ...(text === undefined ? {} : { text }),
    ...(buttonLabel === undefined ? {} : { buttonLabel }),
    ...(imageUrl === undefined
      ? {}
      : { image: { src: imageUrl, alt: filled(values.imageAlt) ?? "" } }),
    ...(values.showHowWeWork && points.length > 0
      ? {
          howWeWork: {
            ...(pointsHeading === undefined ? {} : { heading: pointsHeading }),
            points,
          },
        }
      : {}),
    ...(openJobsHeading === undefined ? {} : { openJobsHeading }),
    ...(values.showHowToApply && steps.length > 0
      ? {
          howToApply: {
            ...(stepsHeading === undefined ? {} : { heading: stepsHeading }),
            steps,
          },
        }
      : {}),
  };
}

// --- the picture ------------------------------------------------------------------------------------------------

const EXTENSION_OF: Readonly<Record<string, string>> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

/** True for a kind of picture the bucket takes (no SVG, no GIF). */
export function isCareersPictureType(type: string): boolean {
  return (CAREERS_PICTURE_TYPES as readonly string[]).includes(type);
}

/** The name a new picture is stored under: the Careers folder, a unique name and the ending of its kind. */
export function careersPicturePathFor(file: Pick<File, "type">, unique: string): string {
  return `${CAREERS_PICTURE_FOLDER}${unique}.${EXTENSION_OF[file.type] ?? "jpg"}`;
}

const PUBLIC_PREFIX = `/storage/v1/object/public/${CAREERS_PICTURE_BUCKET}/`;

/**
 * The path of a stored picture in the bucket (`careers/<name>`), from the address the page shows it from; null for an
 * address that is not a file of the Careers folder. Used to take away a file nothing points to any more.
 */
export function careersPicturePathOf(address: string): string | null {
  try {
    const path = decodeURIComponent(new URL(address).pathname);
    if (!path.startsWith(PUBLIC_PREFIX)) return null;
    const name = path.slice(PUBLIC_PREFIX.length);
    return name.startsWith(CAREERS_PICTURE_FOLDER) &&
      !name.slice(CAREERS_PICTURE_FOLDER.length).includes("/")
      ? name
      : null;
  } catch {
    return null;
  }
}
