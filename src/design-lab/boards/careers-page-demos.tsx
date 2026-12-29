"use client";

import { CareersBanner } from "@/components/domain/careers-banner";
import { CareersPoints } from "@/components/domain/careers-points";
import { CareersSteps } from "@/components/domain/careers-steps";
import { JobRowWide, JobRowWideSkeleton } from "@/components/domain/job-row-wide";
import type { JobCardData } from "@/components/domain/job-card";
import { Text } from "@/components/ui/text";
import { Specimen } from "../frame";

/**
 * The parts of the new Careers page (WEB-BL-022, ADR-271): the banner, the wide job row, and the "How we work" points
 * and "How to apply" steps. Made-up words and jobs, and a lab picture; nothing here comes from the site content.
 * Every demo title is a level 2, because a Design Lab board has one level-1 heading.
 */

const PICTURE = {
  src: "/design-lab/sponsor-photos/photo-a.svg",
  alt: "People at work in a bright office",
};

export function CareersBannerDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Text tone="muted">
        The top of the Careers page: the small line, the headline (with the words the admin chose in
        copper), a sentence, the one button that scrolls to the open jobs, the place of the open
        jobs, and a picture or the teal arch panel. Made-up words.
      </Text>
      <Specimen label="Every part, with the arch panel (no picture yet)">
        <CareersBanner
          className="w-full"
          id="lab-careers-banner-full"
          titleAs="h2"
          eyebrow="Careers at findsprop"
          title="Help people find the right home."
          emphasis="right home"
          text="We are building a simpler way to buy, sell and rent property in Tamil Nadu. Come and build it with us."
          action={{ label: "See open jobs", href: "#lab-open-jobs" }}
          place="Chennai, Madurai"
        />
      </Specimen>
      <Specimen label="With a picture from the site's picture storage">
        <CareersBanner
          className="w-full"
          id="lab-careers-banner-picture"
          titleAs="h2"
          eyebrow="Careers at findsprop"
          title="Help people find the right home."
          text="We are building a simpler way to buy, sell and rent property in Tamil Nadu."
          action={{ label: "See open jobs", href: "#lab-open-jobs" }}
          place="Chennai"
          image={PICTURE}
        />
      </Specimen>
      <Specimen label="Only the headline, as when the admin leaves every other box empty, or no job is open (no button, no place)">
        <CareersBanner
          className="w-full"
          id="lab-careers-banner-minimal"
          titleAs="h2"
          title="Help people find the right home."
        />
      </Specimen>
      <Specimen label="A very long headline, line and unbroken word">
        <CareersBanner
          className="w-full"
          id="lab-careers-banner-long"
          titleAs="h2"
          eyebrow="Careers at a company with a really quite long name indeed"
          title="Come and help thousands of families across Tamil Nadu and beyond find the right home, Supercalifragilisticexpialidocious-0123456789-0123456789"
          text="A sentence with a very long unbroken word: Pneumonoultramicroscopicsilicovolcanoconiosis-0123456789-0123456789-0123456789 and then more words to fill the lines."
          action={{
            // The longest button words the admin may save (24 characters), in the widest letters.
            label: "WWWWWWWWWWWWWWWWWWWWWWWW",
            href: "#lab-open-jobs",
          }}
          place="Chennai, Coimbatore, Madurai and 4 more places"
        />
      </Specimen>
    </div>
  );
}

const ROW_FULL: Omit<JobCardData, "summary" | "snippet"> = {
  href: "#job",
  title: "Sales Associate",
  department: "Sales",
  location: "Chennai",
  workMode: "onsite",
  employmentType: "full_time",
  experience: "0 to 2 years",
  salaryNote: "₹2 lakh a year",
  closesAt: "2026-12-31T18:30:00+05:30",
};

const DUTIES = [
  "Find and meet builders, developers and property partners.",
  "Explain what findsprop does, what it costs and how it helps them.",
  "Help new builders list their projects.",
];

export function JobRowWideDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Text tone="muted">
        One open job across the full width, shown while three or fewer jobs are open: the facts, the
        one button, and the first three duties of the job. Missing facts are left out. Made-up jobs.
      </Text>
      <Specimen label="Every fact and three duties">
        <JobRowWide className="w-full" job={ROW_FULL} duties={DUTIES} />
      </Specimen>
      <Specimen label="No experience, no pay and no closing date: no empty line is left">
        <JobRowWide
          className="w-full"
          job={{ ...ROW_FULL, experience: undefined, salaryNote: null, closesAt: null }}
          duties={DUTIES}
        />
      </Specimen>
      <Specimen label="No duties: the facts take the whole row">
        <JobRowWide className="w-full" job={{ ...ROW_FULL, department: null }} />
      </Specimen>
      <Specimen label="A very long title, place and duty">
        <JobRowWide
          className="w-full"
          job={{
            ...ROW_FULL,
            title:
              "Senior Regional Manager for Residential Projects Across Tamil Nadu and Neighbouring States",
            location: "Supercalifragilisticexpialidocious-Nagar-0123456789-0123456789",
            experience: "10 or more years, with at least five in a leadership role",
            workMode: "hybrid",
            employmentType: "contract",
          }}
          duties={[
            "Pneumonoultramicroscopicsilicovolcanoconiosis-0123456789-0123456789-0123456789 and then more words to fill the line.",
          ]}
        />
      </Specimen>
      <Specimen label="Loading">
        <JobRowWideSkeleton className="w-full" />
      </Specimen>
    </div>
  );
}

const POINTS = [
  {
    title: "Start with the buyer",
    text: "A home is one of the biggest decisions people make. We keep the facts clear and review listings before they go live.",
  },
  {
    title: "Meet people in person",
    text: "Builders and owners trust people they have met, so we visit them.",
  },
  {
    title: "Learn new tools",
    text: "Our search and assistant use AI. You will learn to use them and explain them to others.",
  },
  {
    title: "Own your results",
    text: "You will know your goals and see what your work brings in.",
  },
];

const STEPS = [
  { title: "Choose a job", text: "Read what the work is and what we are looking for." },
  { title: "Send your resume", text: "Use the Apply button on the job page." },
  {
    title: "We get in touch",
    text: "If your profile fits, we contact you to arrange an interview.",
  },
];

export function CareersSectionsDemo() {
  return (
    <div className="flex flex-col gap-10">
      <Text tone="muted">
        &ldquo;How we work&rdquo; (a heading with up to six points) and &ldquo;How to apply&rdquo;
        (up to five numbered steps). Every word is the admin&apos;s; a box left empty is not drawn.
        Made-up words.
      </Text>
      <Specimen label="How we work: a heading and four points">
        <CareersPoints
          className="w-full"
          id="lab-careers-points"
          heading="How we work"
          items={POINTS}
        />
      </Specimen>
      <Specimen label="How we work with no heading, a point with only a title and one with only a text">
        <CareersPoints
          className="w-full"
          items={[
            { title: "A point with only a title." },
            { text: "A point with only a line of text." },
            ...POINTS.slice(0, 2),
          ]}
        />
      </Specimen>
      <Specimen label="How to apply: three steps">
        <CareersSteps
          className="w-full"
          id="lab-careers-steps"
          heading="How to apply"
          items={STEPS}
        />
      </Specimen>
      <Specimen label="How to apply: five steps with no heading and a very long word">
        <CareersSteps
          className="w-full"
          items={[
            ...STEPS,
            {
              title: "Meet the team.",
              text: "Pneumonoultramicroscopicsilicovolcanoconiosis-0123456789-0123456789-0123456789",
            },
            { title: "Start work.", text: "We agree a start date with you." },
          ]}
        />
      </Specimen>
    </div>
  );
}
