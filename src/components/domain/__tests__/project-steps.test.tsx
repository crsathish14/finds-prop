// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { ProjectFieldValues } from "../project-fields";
import { ProjectDraftsCard } from "../project-drafts-card";
import { ProjectEditingBanner } from "../project-editing-banner";
import { ProjectStepAdmin } from "../project-step-admin";
import { ProjectStepPlace } from "../project-step-place";
import { ProjectStepPrice } from "../project-step-price";
import { ProjectStepReview } from "../project-step-review";
import { ProjectStepStatus } from "../project-step-status";
import { ProjectStepType } from "../project-step-type";
import { ReraFollowUpAlerts } from "../rera-follow-up-alerts";

const VALUES: ProjectFieldValues = {
  name: "Kadal Vista",
  builderId: "b1",
  projectType: "residential",
  propertyType: "apartment",
  offerType: "sale",
  saleType: "new",
  plotStatus: "",
  villaType: "",
  projectStatus: "under_construction",
  price: "7800000",
  priceType: "basic",
  securityDeposit: "",
  maintenancePerMonth: "",
  areaMinSqft: "",
  areaMaxSqft: "",
  bhkOptions: [2, 3],
  landAreaAcres: "",
  towerCount: "",
  floorCount: "",
  possessionDate: "2028-12",
  contactPhone: "",
  city: "Chennai",
  locality: "Navalur",
  address: "",
  latitude: "",
  longitude: "",
  advantages: [],
  nearby: [],
  reraStatus: "registered",
  reraAppliedOn: "",
  reraNumber: "TN/35/Layout/2645/2024",
  reraNotApplicableReason: "",
  description: "",
  specifications: "",
  amenities: [],
  seoTitle: "",
  slug: "kadal-vista",
  seoDescription: "",
};

const TAGS = {
  placeholder: "Add",
  add: "Add",
  remove: "Remove",
  suggestions: "Ideas",
  full: "Full",
};

describe("ProjectStepType", () => {
  const words = {
    title: "What are you building?",
    intro: "Pick one.",
    projectType: "Kind of project",
    propertyType: "What you sell",
    offerType: "Sale or rent?",
    saleType: "New or resale?",
    plotStatus: "Plot kind",
    villaType: "Villa kind",
  };
  const options = {
    projectTypes: [
      { value: "residential", label: "Residential" },
      { value: "commercial", label: "Commercial" },
    ],
    propertyTypes: [
      { value: "apartment", label: "Apartment" },
      { value: "plot", label: "Plot" },
    ],
    offerTypes: [{ value: "sale", label: "Sale" }],
    saleTypes: [
      { value: "new", label: "New project" },
      { value: "resale", label: "Resale" },
    ],
    plotStatuses: [{ value: "investment", label: "Investment" }],
    villaTypes: [{ value: "duplex", label: "Duplex" }],
  };

  it("asks only the questions that apply, and reports a choice", () => {
    const onChange = vi.fn();
    renderWithMessages(
      <ProjectStepType
        values={{ ...VALUES, saleType: "" }}
        onChange={onChange}
        options={options}
        applies={{ offerType: true, saleType: true, plotStatus: false, villaType: false }}
        words={words}
      />,
    );
    expect(screen.getByRole("heading", { name: "What are you building?" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Sale or rent?" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Plot kind" })).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Plot/ }));
    expect(onChange).toHaveBeenCalledWith("propertyType", "plot");
    // New project or resale starts with neither chosen (ADR-275).
    expect(screen.getByRole("group", { name: "New or resale?" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "New project" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Resale" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Resale" }));
    expect(onChange).toHaveBeenCalledWith("saleType", "resale");
  });

  it("hides the property type until the kind of project is chosen, and shows an error beside its question", () => {
    renderWithMessages(
      <ProjectStepType
        values={{ ...VALUES, projectType: "", propertyType: "" }}
        onChange={vi.fn()}
        options={{ ...options, propertyTypes: [] }}
        applies={{ offerType: false, saleType: false, plotStatus: false, villaType: false }}
        errors={{ projectType: "Choose the project type." }}
        words={words}
      />,
    );
    expect(screen.queryByRole("group", { name: "What you sell" })).toBeNull();
    expect(screen.getByText("Choose the project type.")).toBeVisible();
  });
});

describe("ProjectStepPlace", () => {
  const words = {
    title: "Where is it?",
    intro: "Say where.",
    name: "Project name",
    nameHint: "Buyers see this name.",
    city: "City",
    locality: "Locality",
    address: "Address",
    latitude: "Latitude",
    longitude: "Longitude",
    advantages: "Advantages",
    nearby: "Nearby",
    unset: "Choose",
    optional: "(optional)",
    tags: TAGS,
  };

  it("types into the boxes and keeps a city that is not in the list", () => {
    const onChange = vi.fn();
    renderWithMessages(
      <ProjectStepPlace
        values={{ ...VALUES, city: "Karaikudi" }}
        onChange={onChange}
        options={{ cities: [{ value: "Chennai", label: "Chennai" }] }}
        words={words}
      />,
    );
    expect(screen.getByText("Karaikudi")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Project name/), { target: { value: "Kadal" } });
    expect(onChange).toHaveBeenCalledWith("name", "Kadal");
    // Without a place search the two coordinates are typed.
    expect(screen.getByLabelText(/Latitude/)).toBeVisible();
  });
});

describe("ProjectStepPrice", () => {
  const words = {
    title: "Price and size",
    intro: "One price.",
    price: "Starting price",
    buyersSee: "Buyers will see:",
    buyersSeeEmpty: "Type a price.",
    priceType: "Price type",
    priceTypeHelp: "Choose what it includes.",
    unset: "Choose one",
    securityDeposit: "Deposit",
    securityDepositHint: "Rupees.",
    maintenancePerMonth: "Maintenance",
    maintenancePerMonthHint: "Rupees a month.",
    areaMin: "Smallest area",
    areaMax: "Largest area",
    bhk: "BHK",
    landArea: "Land",
    towerCount: "Towers",
    towerCountHint: "A whole number.",
    floorCount: "Floors",
    floorCountHint: "Above the ground.",
    optional: "(optional)",
  };
  const applies = { rentAmounts: false, area: false, bedrooms: true, towersAndFloors: true };
  const options = {
    priceTypes: [
      { value: "basic", label: "Basic price", hint: "Excludes registration and GST." },
      { value: "per_sqft", label: "Per sq ft" },
    ],
  };

  it("says what buyers will see and explains the chosen price type", () => {
    renderWithMessages(
      <ProjectStepPrice
        values={VALUES}
        onChange={vi.fn()}
        options={options}
        applies={applies}
        buyersSee="78 L · Basic price"
        words={words}
      />,
    );
    expect(screen.getByText("Buyers will see:")).toBeVisible();
    expect(screen.getByText(/78 L/)).toBeVisible();
    expect(screen.getByText("Excludes registration and GST.")).toBeVisible();
  });

  it("asks for a price while there is none, and toggles a BHK count", () => {
    const onChange = vi.fn();
    renderWithMessages(
      <ProjectStepPrice
        values={{ ...VALUES, price: "", priceType: "" }}
        onChange={onChange}
        options={options}
        applies={applies}
        buyersSee={null}
        words={words}
      />,
    );
    expect(screen.getByText("Type a price.")).toBeVisible();
    expect(screen.getByText("Choose what it includes.")).toBeVisible();
    fireEvent.click(screen.getByRole("checkbox", { name: "4" }));
    expect(onChange).toHaveBeenCalledWith("bhkOptions", [2, 3, 4]);
  });
});

describe("ProjectStepStatus: the three RERA states (ADR-253)", () => {
  const words = {
    title: "Status and RERA",
    intro: "Say how far.",
    projectStatus: "Where is the work?",
    possession: "Possession",
    reraStatus: "RERA status",
    reraNumber: "RERA number",
    reraAppliedOn: "Date you applied",
    reraAppliedHint: "Add the number later.",
    reraAppliedNote: { title: "You can add the number later", text: "The team will check it." },
    reraReason: "Why not?",
    reraReasonHint: "Buyers see this.",
    optional: "(optional)",
  };
  const options = {
    statuses: [{ value: "under_construction", label: "Under construction" }],
    reraStatuses: [
      { value: "registered", label: "Registered" },
      { value: "applied", label: "Applied" },
      { value: "not_applicable", label: "Not applicable" },
    ],
  };
  const render = (reraStatus: string) =>
    renderWithMessages(
      <ProjectStepStatus
        values={{ ...VALUES, reraStatus }}
        onChange={vi.fn()}
        options={options}
        applies={{ possession: true }}
        words={words}
      />,
    );

  it("asks for the number when registered", () => {
    render("registered");
    expect(screen.getByLabelText(/RERA number/)).toBeVisible();
    expect(screen.queryByText("You can add the number later")).toBeNull();
  });

  it("asks for the day, and says the number can come later, when applied", () => {
    render("applied");
    expect(screen.getByLabelText(/Date you applied/)).toBeVisible();
    expect(screen.getByText("You can add the number later")).toBeVisible();
    expect(screen.queryByLabelText(/RERA number/)).toBeNull();
  });

  it("asks why when not applicable", () => {
    render("not_applicable");
    expect(screen.getByLabelText(/Why not\?/)).toBeVisible();
  });
});

describe("ProjectStepReview", () => {
  const words = {
    title: "Review and send",
    intro: "Check.",
    readyTitle: "Everything is filled in",
    readyText: "Ready to send.",
    problemsTitle: "Fix these before you send",
    problemsText: "Each is on a step.",
    nextTitle: "What happens next",
    next: "Our team checks it.",
  };
  const rows = [
    {
      id: "place",
      label: "Where it is",
      value: "Kadal Vista",
      editText: "Edit",
      editFor: "where it is",
      onEdit: vi.fn(),
    },
  ];

  it("lists each problem with a Fix this button named after its box", () => {
    const onFix = vi.fn();
    renderWithMessages(
      <ProjectStepReview
        rows={rows}
        problems={[
          {
            id: "reraNumber",
            label: "RERA number",
            message: "Enter the RERA number.",
            fixText: "Fix this",
            fixFor: "RERA number",
            onFix,
          },
        ]}
        words={words}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the RERA number.");
    fireEvent.click(screen.getByRole("button", { name: "Fix this RERA number" }));
    expect(onFix).toHaveBeenCalledTimes(1);
    expect(screen.getByText("What happens next")).toBeVisible();
  });

  it("says everything is ready when nothing needs fixing", () => {
    renderWithMessages(<ProjectStepReview rows={rows} problems={[]} words={words} />);
    expect(screen.getByText("Everything is filled in")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("ProjectStepAdmin and the editing banner", () => {
  it("locks the page address of an approved project and shows the builder and the boxes given", () => {
    renderWithMessages(
      <ProjectStepAdmin
        values={VALUES}
        onChange={vi.fn()}
        builders={[{ value: "b1", label: "Kadal Homes" }]}
        slugLocked
        enquiryForm={<p>enquiry form box</p>}
        priceTrends={<p>price trends box</p>}
        words={{
          title: "Admin",
          intro: "Only the team.",
          builder: "Builder",
          builderHint: "Only admins.",
          unset: "Not set",
          seoTitle: "Page title",
          slug: "Slug",
          slugHint: "Page address: /projects/",
          slugLockedHint: "Locked once approved.",
          seoDescription: "Meta description",
          optional: "(optional)",
        }}
      />,
    );
    expect(screen.getByLabelText(/Slug/)).toHaveAttribute("readonly");
    expect(screen.getByText("Locked once approved.")).toBeVisible();
    expect(screen.getByText("enquiry form box")).toBeVisible();
    expect(screen.getByText("price trends box")).toBeVisible();
  });

  it("names the builder being edited for", () => {
    renderWithMessages(
      <ProjectEditingBanner title="You are editing for Kadal Homes">
        The builder can see this project too.
      </ProjectEditingBanner>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("You are editing for Kadal Homes");
  });
});

describe("ProjectDraftsCard", () => {
  const item = (id: string, soon: boolean) => ({
    id,
    name: `Project ${id}`,
    meta: "Residential",
    saved: "Saved 20 Dec",
    daysLeft: soon ? "9 days left" : "86 days left",
    soon,
    continueHref: `#${id}`,
    continueText: "Continue",
    continueFor: `Project ${id}`,
    deleteText: "Delete draft",
    deleteFor: `Project ${id}`,
    onDelete: vi.fn(),
  });

  it("shows the days left and names each button after its draft", () => {
    const first = item("a", false);
    renderWithMessages(
      <ProjectDraftsCard heading="Continue where you stopped" items={[first, item("b", true)]} />,
    );
    expect(screen.getByRole("heading", { name: "Continue where you stopped" })).toBeVisible();
    expect(screen.getByText("86 days left")).toBeVisible();
    expect(screen.getByText("9 days left")).toBeVisible();
    expect(screen.getByRole("link", { name: "Continue Project a" })).toHaveAttribute("href", "#a");
    fireEvent.click(screen.getByRole("button", { name: "Delete draft Project a" }));
    expect(first.onDelete).toHaveBeenCalledTimes(1);
  });
});

describe("ReraFollowUpAlerts", () => {
  const words = {
    checkTitle: "RERA number added, please check",
    checkText: "Still public.",
    waitingTitle: "RERA applied, number missing",
    waitingText: "Ask for the number.",
    checked: "Mark as checked",
    sendBack: "Send back to Pending",
  };
  const row = (id: string) => ({
    id,
    name: `Project ${id}`,
    href: `#${id}`,
    builder: "Builder: Kadal Homes",
  });

  it("draws nothing when both lists are empty", () => {
    const { container } = renderWithMessages(
      <ReraFollowUpAlerts toCheck={[]} waiting={[]} busy={null} onAnswer={vi.fn()} words={words} />,
    );
    expect(container.querySelector("[data-slot='rera-follow-up-lists']")).toBeNull();
  });

  it("reports the answer for the row it was pressed on", () => {
    const onAnswer = vi.fn();
    renderWithMessages(
      <ReraFollowUpAlerts
        toCheck={[row("c1")]}
        waiting={[row("w1")]}
        busy={null}
        onAnswer={onAnswer}
        words={words}
      />,
    );
    expect(screen.getByText("RERA applied, number missing")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Send back to Pending" }));
    expect(onAnswer).toHaveBeenCalledWith("c1", "send_back");
    fireEvent.click(screen.getByRole("button", { name: "Mark as checked" }));
    expect(onAnswer).toHaveBeenCalledWith("c1", "checked");
  });
});
