import { isCareersPictureAddress, type CareersPageSettings, type SiteSettings } from "./schemas";

/**
 * The words of the public Careers page before the super admin has saved the page (WEB-BL-022, ADR-271). The owner
 * approved them on 26 Dec 2026; they are content, not labels, so they live here and not in the message catalogue, and
 * the admin page offers them as the starting text to edit. They claim nothing about perks, team size or awards, because
 * there are no facts for those. Once the page is saved, nothing here is used any more.
 */
export const CAREERS_PAGE_STARTING_WORDS: CareersPageSettings = {
  eyebrow: "Careers at findsprop",
  headline: "Help people find the right home.",
  emphasis: "",
  text: "We are building a simpler way to buy, sell and rent property in Tamil Nadu. Come and build it with us.",
  buttonLabel: "See open jobs",
  imageUrl: "",
  imageAlt: "",
  howWeWork: {
    show: true,
    heading: "How we work",
    points: [
      {
        title: "Start with the buyer.",
        text: "A home is one of the biggest decisions people make. We keep the facts clear and review listings before they go live.",
      },
      {
        title: "Meet people in person.",
        text: "Builders and owners trust people they have met, so we visit them.",
      },
      {
        title: "Learn new tools.",
        text: "Our search and assistant use AI. You will learn to use them and explain them to others.",
      },
      {
        title: "Own your results.",
        text: "You will know your goals and see what your work brings in.",
      },
    ],
  },
  openJobsHeading: "Open jobs",
  howToApply: {
    show: true,
    heading: "How to apply",
    steps: [
      {
        title: "Choose a job.",
        text: "Read what the work is and what we are looking for.",
      },
      {
        title: "Send your resume.",
        text: "Use the Apply button on the job page.",
      },
      {
        title: "We get in touch.",
        text: "If your profile fits, we contact you to arrange an interview.",
      },
    ],
  },
  metaTitle: "Careers at findsprop",
  // Left empty: the search result description is then the message catalogue's.
  metaDescription: "",
};

/** One point or step as drawn: at least one of the two is there. */
export interface CareersPageItem {
  title?: string;
  text?: string;
}

/**
 * What the Careers page draws. A field that is missing is not drawn: the page never invents a word. Only the headline is
 * always present.
 */
export interface CareersPageContent {
  eyebrow?: string;
  headline: string;
  emphasis?: string;
  text?: string;
  buttonLabel?: string;
  image?: { src: string; alt: string };
  /** Present only when the section is shown and has at least one point. */
  howWeWork?: { heading?: string; points: CareersPageItem[] };
  openJobsHeading?: string;
  /** Present only when the section is shown and has at least one step. */
  howToApply?: { heading?: string; steps: CareersPageItem[] };
  /** The search result title and description; the page falls back to the message catalogue's when empty. */
  metaTitle?: string;
  metaDescription?: string;
}

type Stored = SiteSettings["careers_page"];

/** A box left empty or filled with spaces is not drawn. */
function filled(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

function itemsOf(
  items: readonly { title?: string; text?: string }[] | undefined,
): CareersPageItem[] {
  const kept: CareersPageItem[] = [];
  for (const item of items ?? []) {
    const title = filled(item.title);
    const text = filled(item.text);
    if (title === undefined && text === undefined) continue;
    kept.push({
      ...(title === undefined ? {} : { title }),
      ...(text === undefined ? {} : { text }),
    });
  }
  return kept;
}

function resolveSaved(stored: Stored, headline: string): CareersPageContent {
  const eyebrow = filled(stored.eyebrow);
  const emphasis = filled(stored.emphasis);
  const text = filled(stored.text);
  const buttonLabel = filled(stored.buttonLabel);
  const imageUrl = filled(stored.imageUrl);
  const points = itemsOf(stored.howWeWork?.points);
  const steps = itemsOf(stored.howToApply?.steps);
  const pointsHeading = filled(stored.howWeWork?.heading);
  const stepsHeading = filled(stored.howToApply?.heading);
  const openJobsHeading = filled(stored.openJobsHeading);
  const metaTitle = filled(stored.metaTitle);
  const metaDescription = filled(stored.metaDescription);
  return {
    headline,
    ...(eyebrow === undefined ? {} : { eyebrow }),
    ...(emphasis === undefined ? {} : { emphasis }),
    ...(text === undefined ? {} : { text }),
    ...(buttonLabel === undefined ? {} : { buttonLabel }),
    ...(imageUrl !== undefined && isCareersPictureAddress(imageUrl)
      ? { image: { src: imageUrl, alt: filled(stored.imageAlt) ?? "" } }
      : {}),
    ...(stored.howWeWork?.show === true && points.length > 0
      ? {
          howWeWork: { ...(pointsHeading === undefined ? {} : { heading: pointsHeading }), points },
        }
      : {}),
    ...(openJobsHeading === undefined ? {} : { openJobsHeading }),
    ...(stored.howToApply?.show === true && steps.length > 0
      ? { howToApply: { ...(stepsHeading === undefined ? {} : { heading: stepsHeading }), steps } }
      : {}),
    ...(metaTitle === undefined ? {} : { metaTitle }),
    ...(metaDescription === undefined ? {} : { metaDescription }),
  };
}

/**
 * Turns the stored `careers_page` setting into what the page draws. With nothing saved (no headline: the headline is
 * never empty in a saved page) the starting words are used. With a saved page the stored version is used whole: a box
 * left empty is not drawn and a hidden section is not drawn, and neither falls back to the starting words. A picture
 * that the site's picture storage does not serve is left out, so a bad value never breaks the page. It never throws.
 */
export function resolveCareersPage(stored: Stored | undefined): CareersPageContent {
  const headline = filled(stored?.headline);
  if (stored === undefined || headline === undefined) {
    return resolveSaved(CAREERS_PAGE_STARTING_WORDS, CAREERS_PAGE_STARTING_WORDS.headline);
  }
  return resolveSaved(stored, headline);
}
