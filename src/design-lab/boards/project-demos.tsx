"use client";

import { DynamicForm, type DynamicFormField } from "@/components/domain/dynamic-form";
import {
  ProjectFormCard,
  ProjectFormConsent,
  ProjectFormSent,
  ProjectFormTitle,
} from "@/features/projects/project-form-card";
import { ProjectLeadCard } from "@/features/projects/project-lead-card.client";
import { ProjectMobileBar } from "@/features/projects/project-mobile-bar";
import { ProjectNotFound } from "@/features/projects/project-not-found";
import { ProjectScreen } from "@/features/projects/project-screen";
import { ProjectSkeleton } from "@/features/projects/project-skeleton";
import type { ProjectData, ProjectUnit } from "@/features/projects/types";
import { Specimen } from "../frame";

const PICTURES = "/design-lab/listings";

/** A project's own form, as the form builder could store it (the real ones are the content team's data). */
const ASSIGNED_FIELDS: DynamicFormField[] = [
  { label: "Your name", key: "name", type: "text", required: true },
  { label: "Mobile", key: "mobile", type: "text", required: true },
  { label: "Preferred visit day", key: "visit_date", type: "date", required: true },
  {
    label: "I am looking for",
    key: "looking_for",
    type: "dropdown",
    options: ["2 BHK", "3 BHK", "4 BHK"],
    required: false,
  },
  { label: "Message", key: "message", type: "textarea", max: 300, required: false },
];

/** The assigned form inside the enquiry card, as the project page draws it (nothing is sent here). */
function AssignedFormCard(props: Partial<React.ComponentProps<typeof DynamicForm>>) {
  return (
    <ProjectFormCard className="w-full">
      <ProjectFormTitle />
      <DynamicForm
        fields={ASSIGNED_FIELDS}
        buttonText="Book a visit"
        compact
        locked={{ mobile: { value: PHONE, hint: "The number you signed in with." } }}
        consent={<ProjectFormConsent developerName="Kadal Homes" />}
        onSubmit={() => undefined}
        {...props}
      />
    </ProjectFormCard>
  );
}
const FRAME = "w-full rounded-xl border border-line bg-canvas";

const UNITS: ProjectUnit[] = [
  ["A-101", 1, 2, 1050, "East", 78_00_000, "available"],
  ["A-102", 1, 3, 1450, "North", 1_12_00_000, "hold"],
  ["A-201", 2, 2, 1060, "East", 80_00_000, "sold"],
  ["A-202", 2, 3, 1460, "North", 1_14_00_000, "available"],
  ["B-301", 3, 3, 1480, "West", 1_18_00_000, "available"],
  ["B-302", 3, 2, 1075, "South", 84_00_000, "blocked"],
].map(([number, floor, bhk, areaSqft, facing, price, status]) => ({
  number: number as string,
  floor: floor as number,
  bhk: bhk as number,
  areaSqft: areaSqft as number,
  facing: facing as string,
  price: price as number,
  status: status as ProjectUnit["status"],
  floorPlanPath: null,
}));

const TREND = [7650, 7720, 7810, 7900, 8020, 8110, 8230, 8350].map((pricePerSqft, index) => ({
  month: `2026-${String(index + 3).padStart(2, "0")}-01`,
  pricePerSqft,
}));

/** A project with everything the page can show. */
const FULL: ProjectData = {
  id: "00000000-0000-4000-8000-000000000001",
  slug: "kadal-vista",
  name: "Kadal Vista",
  developer: { id: "b1", name: "Kadal Homes" },
  status: "under_construction",
  propertyType: "apartment",
  offerType: null,
  plotStatus: null,
  villaType: null,
  extraFields: {},
  price: 78_00_000,
  priceType: "basic",
  securityDeposit: null,
  maintenancePerMonth: null,
  areaMinSqft: null,
  areaMaxSqft: null,
  bhkOptions: [2, 3],
  landAreaAcres: 4.2,
  totalUnits: 320,
  possessionDate: "2028-12-31",
  contactPhone: "+914412345678",
  locality: "OMR Navalur",
  advantages: ["5 min to the IT corridor", "Near the beach road", "Schools within 2 km"],
  nearby: ["Navalur junction", "Shopping mall", "Hospital"],
  reraApplicable: true,
  reraNumber: "TN/SAMPLE/0000",
  reraNotApplicableReason: null,
  description:
    "Kadal Vista is a gated community of mid-rise towers around landscaped courtyards on the OMR corridor. This is sample copy: the real description comes from the developer's project record.",
  specifications:
    "Structure: RCC framed structure\nFlooring: Vitrified tiles in living areas\nKitchen: Granite counter with provision for modular fittings\nDoors: Teak frame main door, flush internal doors",
  amenities: [
    "Clubhouse",
    "Swimming Pool",
    "Gym",
    "Children Play Area",
    "24x7 Security",
    "Power Backup",
    "Car Park",
  ],
  images: ["a", "b", "c", "a", "b", "c"],
  floorPlans: ["plan-1", "plan-2", "plan-3"],
  plotImages: ["plot-1", "plot-2", "plot-3"],
  videos: ["https://example.com/walkthrough", "https://example.com/amenities"],
  brochurePath: "brochure.pdf",
  seoTitle: null,
  seoDescription: null,
  featured: true,
  units: UNITS,
  unitCount: 320,
  availableCount: 184,
  trend: TREND,
};

/** A project the developer has told us little about: the page leaves the empty sections out. */
const SPARSE: ProjectData = {
  ...FULL,
  name: "Sea Breeze Towers",
  slug: "sea-breeze-towers",
  developer: { id: "b2", name: "Marina Group" },
  status: null,
  propertyType: "apartment",
  offerType: null,
  plotStatus: null,
  villaType: null,
  price: 1_05_00_000,
  priceType: "basic",
  securityDeposit: null,
  maintenancePerMonth: null,
  areaMinSqft: null,
  areaMaxSqft: null,
  bhkOptions: [3],
  landAreaAcres: null,
  totalUnits: null,
  possessionDate: null,
  contactPhone: "4412345678",
  locality: "Velachery",
  advantages: [],
  nearby: [],
  reraApplicable: false,
  reraNumber: null,
  reraNotApplicableReason: null,
  description: null,
  specifications: null,
  amenities: [],
  images: [],
  floorPlans: [],
  plotImages: [],
  videos: [],
  brochurePath: null,
  featured: false,
  units: [],
  unitCount: 0,
  availableCount: 0,
  trend: [],
};

/** A plotted layout: plots priced per sq ft, an area range, no bedrooms, and no RERA with the reason shown in public. */
const PLOTS: ProjectData = {
  ...FULL,
  name: "Thendral Gardens",
  slug: "thendral-gardens",
  developer: { id: "b3", name: "Thendral Estates" },
  status: "ready_to_move",
  propertyType: "plot",
  price: 2_450,
  priceType: "per_sqft",
  securityDeposit: null,
  maintenancePerMonth: null,
  areaMinSqft: 1200,
  areaMaxSqft: 2400,
  bhkOptions: [],
  possessionDate: null,
  locality: "Tambaram",
  reraApplicable: false,
  reraNumber: null,
  reraNotApplicableReason: "A small layout below the size that needs registration.",
  units: [],
  unitCount: 0,
  availableCount: 0,
  trend: [],
};

/** A commercial office for rent: the For rent tag, a rent price type and an area range. */
const OFFICE_FOR_RENT: ProjectData = {
  ...FULL,
  name: "Marina Trade Centre",
  slug: "marina-trade-centre",
  developer: { id: "b2", name: "Marina Group" },
  status: "new_launch",
  propertyType: "office",
  offerType: "rent",
  price: 85,
  priceType: "rent_per_sqft_month",
  securityDeposit: null,
  maintenancePerMonth: null,
  areaMinSqft: 500,
  areaMaxSqft: 2500,
  bhkOptions: [],
  possessionDate: "2027-06-01",
  locality: "Anna Nagar",
  units: [],
  unitCount: 0,
  availableCount: 0,
  trend: [],
};

const pictureOf = (path: string) => {
  const letter = path.at(0);
  const file = letter === "b" ? "home-b" : letter === "c" ? "home-c" : "home-a";
  return `${PICTURES}/${file}.svg`;
};

/** Fixed, so the pictures never change with the day they are taken. */
const PHONE = "+91 98••• ••345";
const WINDOW = { visitDateMin: "2026-11-06", visitDateMax: "2027-11-06" };

function Screen({
  project,
  brochure,
  signedIn,
}: {
  project: ProjectData;
  brochure: boolean;
  signedIn: boolean;
}) {
  return (
    <div className={FRAME}>
      <ProjectScreen
        project={project}
        titleAs="h2"
        imageSources={project.images.map(pictureOf)}
        floorPlanSources={project.floorPlans.map(() => `${PICTURES}/home-a.svg`)}
        plotPhotoSources={project.plotImages.map(() => `${PICTURES}/home-a.svg`)}
        brochureSource={brochure ? "https://example.com/brochure.pdf" : null}
        enquiry={
          signedIn ? (
            <ProjectLeadCard state="form" phone={PHONE} {...WINDOW} />
          ) : (
            <ProjectLeadCard state="signed_out" />
          )
        }
      />
    </div>
  );
}

/** The bar a phone has; the real one is pinned to the bottom of the screen. */
const IN_PAGE = "static border border-line lg:block";

/** The project page with everything, with little given, not found and loading, then the enquiry card and the phone bar. */
export function ProjectPageDemo() {
  return (
    <div className="flex flex-col gap-14">
      <Specimen
        label="A project with everything: gallery, overview, about, amenities, specifications, units, floor plans, price trend, location and videos"
        className="w-full"
      >
        <Screen project={FULL} brochure signedIn={false} />
      </Specimen>
      <Specimen
        label="A project with little given: one price, no picture, no RERA, no units or trend; the empty sections are left out"
        className="w-full"
      >
        <Screen project={SPARSE} brochure={false} signedIn />
      </Specimen>
      <Specimen
        label="A plotted layout: priced per sq ft, a smallest and a largest area, no bedrooms, and the reason RERA does not apply shown to the public"
        className="w-full"
      >
        <Screen project={PLOTS} brochure={false} signedIn={false} />
      </Specimen>
      <Specimen
        label="A commercial office for rent: the For rent tag, a rent price type per sq ft per month and an area range"
        className="w-full"
      >
        <Screen project={OFFICE_FOR_RENT} brochure={false} signedIn={false} />
      </Specimen>
      <Specimen
        label="Enquiry card, visitor not signed in: the gate (sending needs a phone sign-in)"
        className="w-full max-w-md"
      >
        <ProjectLeadCard state="signed_out" className="w-full" />
      </Specimen>
      <Specimen
        label="Enquiry card, signed in: Enquire chosen; the phone is the account's and cannot be changed"
        className="w-full max-w-md"
      >
        <ProjectLeadCard state="form" phone={PHONE} {...WINDOW} className="w-full" />
      </Specimen>
      <Specimen
        label="Enquiry card: Site visit chosen, which asks for a date from today to a year ahead"
        className="w-full max-w-md"
      >
        <ProjectLeadCard
          state="form"
          phone={PHONE}
          {...WINDOW}
          className="w-full"
          defaultKind="site_visit"
          values={{ name: "Priya Raman", visitDate: "2026-11-08" }}
        />
      </Specimen>
      <Specimen label="Enquiry card: what is missing is marked" className="w-full max-w-md">
        <ProjectLeadCard
          state="form"
          phone={PHONE}
          {...WINDOW}
          className="w-full"
          defaultKind="site_visit"
          errors={{
            name: "Your name is required.",
            visitDate: "Choose a date for the visit.",
          }}
        />
      </Specimen>
      <Specimen label="Enquiry card: too many requests this hour" className="w-full max-w-md">
        <ProjectLeadCard
          state="form"
          phone={PHONE}
          {...WINDOW}
          className="w-full"
          rateLimited
          values={{ name: "Priya Raman" }}
        />
      </Specimen>
      <Specimen
        label="Enquiry card: the request could not be sent, try again"
        className="w-full max-w-md"
      >
        <ProjectLeadCard
          state="form"
          phone={PHONE}
          {...WINDOW}
          className="w-full"
          failed
          values={{ name: "Priya Raman" }}
        />
      </Specimen>
      <Specimen label="Enquiry card: sent" className="w-full max-w-md">
        <ProjectLeadCard state="sent" className="w-full" />
      </Specimen>
      <Specimen
        label="Enquiry card with the project's own form (set by the admin): the same card and heading; the phone is the account's and locked; the form's own button words"
        className="w-full max-w-md"
      >
        <AssignedFormCard />
      </Specimen>
      <Specimen
        label="The project's own form: what is missing is marked, and what was typed is kept"
        className="w-full max-w-md"
      >
        <AssignedFormCard
          values={{ name: "", visit_date: "" }}
          errors={{ name: "This field is required.", visit_date: "This field is required." }}
        />
      </Specimen>
      <Specimen
        label="The project's own form: too many requests this hour, and the request could not be sent"
        className="w-full max-w-md"
      >
        <div className="flex w-full flex-col gap-6">
          <AssignedFormCard
            rateLimited
            values={{ name: "Priya Raman", visit_date: "2026-11-08" }}
          />
          <AssignedFormCard failed values={{ name: "Priya Raman", visit_date: "2026-11-08" }} />
        </div>
      </Specimen>
      <Specimen
        label="The project's own form: sent (the form's own success words when it has them)"
        className="w-full max-w-md"
      >
        <ProjectFormCard className="w-full">
          <ProjectFormSent message="Thank you. Our site team will call you to confirm your visit." />
        </ProjectFormCard>
      </Specimen>
      <Specimen
        label="The phone's bar with Call, WhatsApp and Enquire (pinned to the bottom of a phone; here it sits in the page)"
        className="w-full max-w-md"
      >
        <div className="w-full">
          <ProjectMobileBar
            contact={{ call: "tel:+914412345678", whatsapp: "https://wa.me/914412345678" }}
            className={IN_PAGE}
          />
        </div>
      </Specimen>
      <Specimen
        label="The phone's bar for a project with no number: Enquire alone"
        className="w-full max-w-md"
      >
        <div className="w-full">
          <ProjectMobileBar contact={{ call: null, whatsapp: null }} className={IN_PAGE} />
        </div>
      </Specimen>
      <Specimen label="Project not found" className="w-full">
        <div className={FRAME}>
          <ProjectNotFound titleAs="h2" />
        </div>
      </Specimen>
      <Specimen label="Loading" className="w-full">
        <div className={FRAME}>
          <ProjectSkeleton />
        </div>
      </Specimen>
    </div>
  );
}
