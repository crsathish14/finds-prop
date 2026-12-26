"use client";

import { useState } from "react";
import {
  CareersItemsField,
  type CareersItemRow,
  type CareersItemsWords,
} from "@/components/domain/careers-items-field";
import { CareersPictureField } from "@/components/domain/careers-picture-field";
import {
  SiteCareersFields,
  type SiteCareersErrors,
  type SiteCareersLimits,
  type SiteCareersValues,
} from "@/components/domain/site-careers-fields";
import { SiteCareersPreview } from "@/components/domain/site-careers-preview";
import { SiteContentLayout } from "@/components/domain/site-content-layout";
import { Alert } from "@/components/patterns/alert";
import { Text } from "@/components/ui/text";
import { Specimen } from "../frame";
import { SaveBar } from "./admin-site-content-demos";

/**
 * The Careers page content editor in its states (WEB-BL-022, ADR-273): the whole page of boxes with its preview and save
 * bar, the list of points and steps, and the banner picture box. Made-up words, a lab picture, and nothing here goes
 * anywhere. Every demo title is a level 2, because a Design Lab board has one level-1 heading.
 */

const PICTURE = "/design-lab/sponsor-photos/photo-a.svg";

const LIMITS: SiteCareersLimits = {
  eyebrow: 80,
  headline: 120,
  emphasis: 120,
  text: 400,
  buttonLabel: 24,
  imageAlt: 160,
  sectionHeading: 80,
  itemTitle: 80,
  itemText: 300,
  points: 6,
  steps: 5,
  openJobsHeading: 80,
  metaTitle: 70,
  metaDescription: 200,
};

const rows = (prefix: string, items: { title: string; text: string }[]): CareersItemRow[] =>
  items.map((item, index) => ({ id: `${prefix}-${index + 1}`, ...item }));

const POINTS = rows("point", [
  {
    title: "Start with the buyer",
    text: "A home is one of the biggest decisions people make. We keep the facts clear and review listings before they go live.",
  },
  { title: "Meet people in person", text: "Builders and owners trust people they have met." },
  { title: "Learn new tools", text: "Our search and assistant use AI." },
  { title: "Own your results", text: "You will know your goals." },
]);

const STEPS = rows("step", [
  { title: "Choose a job", text: "Read what the work is and what we are looking for." },
  { title: "Send your resume", text: "Use the Apply button on the job page." },
  { title: "We get in touch", text: "If your profile fits, we contact you." },
]);

const FILLED: SiteCareersValues = {
  eyebrow: "Careers at findsprop",
  headline: "Help people find the right home.",
  emphasis: "right home",
  text: "We are building a simpler way to buy, sell and rent property in Tamil Nadu. Come and build it with us.",
  buttonLabel: "See open jobs",
  imageUrl: PICTURE,
  imageAlt: "People at work in a bright office",
  showHowWeWork: true,
  howWeWorkHeading: "How we work",
  points: POINTS,
  openJobsHeading: "Open jobs",
  showHowToApply: true,
  howToApplyHeading: "How to apply",
  steps: STEPS,
  metaTitle: "Careers at findsprop",
  metaDescription: "",
};

const items = (list: { title: string; text: string }[]) =>
  list.filter((item) => item.title.trim() !== "" || item.text.trim() !== "");

/** The preview as the page works it out: an empty box and a hidden section are left out. */
function preview(values: SiteCareersValues) {
  const points = items(values.points);
  const steps = items(values.steps);
  return (
    <SiteCareersPreview
      headline={values.headline.trim() || "Your headline"}
      emphasis={values.emphasis.trim() || undefined}
      eyebrow={values.eyebrow.trim() || undefined}
      text={values.text.trim() || undefined}
      buttonLabel={values.buttonLabel.trim() || undefined}
      image={values.imageUrl ? { src: values.imageUrl, alt: "" } : undefined}
      howWeWork={
        values.showHowWeWork && points.length > 0
          ? { heading: values.howWeWorkHeading.trim() || undefined, points }
          : undefined
      }
      openJobsHeading={values.openJobsHeading.trim() || undefined}
      howToApply={
        values.showHowToApply && steps.length > 0
          ? { heading: values.howToApplyHeading.trim() || undefined, steps }
          : undefined
      }
    />
  );
}

function CareersPage({
  initial,
  errors,
  emphasisMissing = false,
  pictureError,
  top,
  saving = false,
}: {
  initial: SiteCareersValues;
  errors?: SiteCareersErrors;
  emphasisMissing?: boolean;
  pictureError?: string;
  top?: React.ReactNode;
  saving?: boolean;
}) {
  const [values, setValues] = useState(initial);
  return (
    <SiteContentLayout
      title="Careers page"
      description="Every sentence and the picture of the public Careers page. A box left empty is left out of the page."
      back={{ href: "#back-to-careers", label: "Back to Careers" }}
      previewLabel="Preview"
      preview={preview(values)}
      {...(top ? { top } : {})}
      footer={<SaveBar saving={saving} />}
      headingLevel="h2"
    >
      <SiteCareersFields
        values={values}
        {...(errors ? { errors } : {})}
        onChange={setValues}
        limits={LIMITS}
        emphasisMissing={emphasisMissing}
        disabled={saving}
        picture={{
          state: "idle",
          error: pictureError,
          onFile: () => setValues((current) => ({ ...current, imageUrl: PICTURE })),
          onRemove: () => setValues((current) => ({ ...current, imageUrl: "", imageAlt: "" })),
        }}
      />
    </SiteContentLayout>
  );
}

export function SiteCareersPageDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Text tone="muted">
        The page that edits the words and picture of the public Careers page, opened from the Page
        content button of the Careers list. It has no tab bar, only a way back. Made-up words.
      </Text>
      <Specimen label="The page as it opens with the starting words (try it: add, remove and move points; hide a section; choose and remove the picture; the preview follows)">
        <CareersPage initial={FILLED} />
      </Specimen>
      <Specimen label="Saved with problems: the headline is empty, words to colour are not in the headline, the picture has no description, one point has no room left">
        <CareersPage
          initial={{
            ...FILLED,
            headline: "",
            emphasis: "dream home",
            imageAlt: "",
            points: POINTS.slice(0, 1),
            steps: [],
            showHowToApply: false,
          }}
          emphasisMissing
          errors={{
            fields: {
              headline: "This field is required.",
              imageAlt: "This field is required.",
              metaTitle: "Use at most 70 characters.",
            },
            points: { "point-1": { title: "Use at most 80 characters." } },
          }}
          top={
            <Alert tone="danger" title="4 things need attention">
              Check the boxes marked below, then save again.
            </Alert>
          }
        />
      </Specimen>
    </div>
  );
}

const ITEM_WORDS: CareersItemsWords = {
  row: "Point",
  titleLabel: "Point title",
  textLabel: "Point text",
  add: "Add point",
  remove: "Remove",
  drag: "Drag",
  moveUp: "Move up",
  moveDown: "Move down",
  empty: "No points yet.",
  full: "The list is full.",
};

function ItemsList({
  initial,
  max = 6,
  errors,
}: {
  initial: CareersItemRow[];
  max?: number;
  errors?: Record<string, { title?: string; text?: string }>;
}) {
  const [list, setList] = useState(initial);
  return (
    <CareersItemsField
      className="w-full"
      title="Points"
      items={list}
      onChange={setList}
      max={max}
      limits={{ title: LIMITS.itemTitle, text: LIMITS.itemText }}
      words={ITEM_WORDS}
      {...(errors ? { errors } : {})}
    />
  );
}

export function CareersItemsFieldDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Text tone="muted">
        The list of points of &ldquo;How we work&rdquo; (up to six) and steps of &ldquo;How to
        apply&rdquo; (up to five): a title and a sentence each, added, removed and reordered with
        the grip or the arrows. A row with both boxes empty is left out of the page. Made-up words.
      </Text>
      <Specimen label="Four points (try it)">
        <ItemsList initial={POINTS} />
      </Specimen>
      <Specimen label="No points yet">
        <ItemsList initial={[]} />
      </Specimen>
      <Specimen label="Full list with a problem on a row and a very long word">
        <ItemsList
          initial={[
            ...POINTS,
            ...rows("long", [
              {
                title: "Pneumonoultramicroscopicsilicovolcanoconiosis-0123456789-0123456789",
                text: "Pneumonoultramicroscopicsilicovolcanoconiosis-0123456789-0123456789-0123456789",
              },
            ]),
            ...rows("last", [{ title: "", text: "A point with only a sentence." }]),
          ]}
          errors={{ "point-2": { text: "Use at most 300 characters." } }}
        />
      </Specimen>
    </div>
  );
}

function PictureBox({
  initialSrc,
  initialAlt,
  state = "idle",
  error,
  altError,
}: {
  initialSrc: string;
  initialAlt: string;
  state?: "idle" | "uploading";
  error?: string;
  altError?: string;
}) {
  const [src, setSrc] = useState(initialSrc);
  const [alt, setAlt] = useState(initialAlt);
  return (
    <CareersPictureField
      className="w-full"
      src={src}
      alt={alt}
      onAltChange={setAlt}
      altMax={LIMITS.imageAlt}
      state={state}
      error={error}
      altError={altError}
      onFile={() => setSrc(PICTURE)}
      onRemove={() => {
        setSrc("");
        setAlt("");
      }}
      words={{
        title: "Picture",
        hint: "A landscape photo of your team or office, at least 1600 by 1000 pixels, up to 480 KB. Without one, the teal arch panel is shown.",
        choose: "Choose a picture",
        replace: "Replace picture",
        remove: "Remove picture",
        uploading: "Uploading",
        none: "No picture: the teal panel is shown.",
        previewAlt: "The banner picture",
        altLabel: "What the picture shows",
        altHint: "Read aloud to people who cannot see the picture. Needed when there is a picture.",
      }}
    />
  );
}

export function CareersPictureFieldDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Text tone="muted">
        The banner picture box: choose, replace or remove a picture, and say what it shows. A
        picture over 480 KB is offered a lower quality first (the prompt of every upload box). Lab
        picture; choosing a file only shows it.
      </Text>
      <Specimen label="No picture: the public page shows the teal arch panel (try choosing one)">
        <PictureBox initialSrc="" initialAlt="" />
      </Specimen>
      <Specimen label="A picture with its description (try replacing and removing)">
        <PictureBox initialSrc={PICTURE} initialAlt="People at work in a bright office" />
      </Specimen>
      <Specimen label="Uploading">
        <PictureBox initialSrc={PICTURE} initialAlt="People at work" state="uploading" />
      </Specimen>
      <Specimen label="A picture that could not be used, and a missing description">
        <PictureBox
          initialSrc={PICTURE}
          initialAlt=""
          error="Use a JPEG, PNG or WebP picture."
          altError="This field is required."
        />
      </Specimen>
    </div>
  );
}
