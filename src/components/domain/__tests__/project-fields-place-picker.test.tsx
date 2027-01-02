// @vitest-environment jsdom
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { optionTexts } from "../../../../tests/select";
import type { PlacePickerFieldProps } from "../place-picker";
import { ProjectFields, type ProjectFieldValues, type ProjectFieldsWords } from "../project-fields";

const WORDS: ProjectFieldsWords = {
  basics: { title: "Basics", description: "The essentials." },
  location: { title: "Location", description: "Where it is." },
  rera: { title: "RERA", description: "Registration." },
  details: { title: "Details", description: "More." },
  media: { title: "Media", description: "Pictures." },
  seo: { title: "SEO", description: "Search." },
  name: "Project name",
  builder: "Builder",
  builderHint: "Only admins can assign.",
  unset: "Not set",
  projectType: "Project type",
  propertyType: "Property type",
  offerType: "This project is for",
  plotStatus: "Plot status",
  villaType: "Villa type",
  projectStatus: "Status",
  price: "Starting price",
  priceType: "Price type",
  securityDeposit: "Security deposit",
  securityDepositHint: "Rupees, such as 100000.",
  maintenancePerMonth: "Maintenance per month",
  maintenancePerMonthHint: "Rupees a month, such as 3000.",
  areaMin: "Minimum area",
  areaMax: "Maximum area",
  bhk: "BHK options",
  landArea: "Land area",
  towerCount: "Number of towers or blocks",
  towerCountHint: "A whole number, such as 3.",
  floorCount: "Floors (G + N)",
  floorCountHint: "Floors above the ground floor: G + 12 means 12.",
  possession: "Possession",
  contactPhone: "Contact phone",
  city: "City",
  locality: "Locality",
  address: "Address",
  latitude: "Latitude",
  longitude: "Longitude",
  advantages: "Location advantages",
  nearby: "Nearby places",
  reraStatus: "RERA status",
  reraAppliedOn: "Date you applied",
  reraAppliedHint: "Choose Registered later.",
  reraNumber: "RERA number",
  reraReason: "Why is RERA not applicable?",
  reraReasonHint: "This reason will be shown publicly.",
  description: "Description",
  specifications: "Specifications",
  amenities: "Amenities",
  seoTitle: "Page title",
  slug: "Slug",
  slugHint: "Page address: /projects/",
  slugLockedHint: "Cannot be changed once approved.",
  seoDescription: "Meta description",
  optional: "(optional)",
  tags: {
    placeholder: "Add another",
    add: "Add",
    remove: "Remove",
    suggestions: "Suggestions",
    full: "The list is full.",
  },
};

const OPTIONS = {
  cities: [
    { value: "Chennai", label: "Chennai" },
    { value: "Madurai", label: "Madurai" },
  ],
  projectTypes: [{ value: "residential", label: "Residential" }],
  propertyTypes: [{ value: "apartment", label: "Apartment" }],
  offerTypes: [{ value: "sale", label: "Sale" }],
  plotStatuses: [],
  villaTypes: [],
  priceTypes: [{ value: "basic", label: "Basic price" }],
  statuses: [{ value: "new_launch", label: "New launch" }],
  reraStatuses: [{ value: "not_applicable", label: "Not applicable" }],
};

const VALUES: ProjectFieldValues = {
  name: "Kadal Vista",
  builderId: "b1",
  projectType: "",
  propertyType: "",
  offerType: "",
  saleType: "",
  plotStatus: "",
  villaType: "",
  projectStatus: "",
  price: "",
  priceType: "",
  securityDeposit: "",
  maintenancePerMonth: "",
  areaMinSqft: "",
  areaMaxSqft: "",
  bhkOptions: [3],
  landAreaAcres: "",
  towerCount: "",
  floorCount: "",
  possessionDate: "",
  contactPhone: "",
  city: "Chennai",
  locality: "OMR",
  address: "Old Mahabalipuram Road",
  latitude: "",
  longitude: "",
  advantages: [],
  nearby: [],
  reraStatus: "not_applicable",
  reraNumber: "",
  reraAppliedOn: "",
  reraNotApplicableReason: "",
  description: "",
  specifications: "",
  amenities: [],
  seoTitle: "",
  slug: "kadal-vista",
  seoDescription: "",
};

const APPLIES = {
  offerType: false,
  plotStatus: false,
  villaType: false,
  bedrooms: true,
  area: false,
  possession: true,
  rentAmounts: false,
};

/** A stand-in for the page's place picker: one button that reports a fixed place, so no network is involved. */
function FakePicker({ id, disabled, onPick }: PlacePickerFieldProps) {
  return (
    <span id={id}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPick({ label: "Navalur", lat: 12.84701234, lng: 80.2271 })}
      >
        Pick place
      </button>
    </span>
  );
}

/** The same, for a place that comes with a full address. */
function FakeAddressPicker({ id, onPick }: PlacePickerFieldProps) {
  return (
    <span id={id}>
      <button
        type="button"
        onClick={() =>
          onPick({
            label: "Kadaikulam",
            lat: 9.9252,
            lng: 78.1198,
            address: "Kadaikulam, Madurai, Tamil Nadu, India",
          })
        }
      >
        Pick address place
      </button>
    </span>
  );
}

function Live({
  spy,
  ...props
}: Partial<React.ComponentProps<typeof ProjectFields>> & {
  spy?: (name: string, value: unknown) => void;
}) {
  const [values, setValues] = useState(VALUES);
  return (
    <ProjectFields
      values={values}
      onChange={(name, value) => {
        spy?.(name, value);
        setValues((now) => ({ ...now, [name]: value }));
      }}
      options={OPTIONS}
      applies={APPLIES}
      words={WORDS}
      {...props}
    />
  );
}

describe("UT-project-fields with a place picker (ADR-140)", () => {
  it("has no picker unless the page gives one", () => {
    render(<Live />);
    expect(screen.queryByRole("button", { name: "Pick place" })).toBeNull();
  });

  it("draws the picker in the Location section and writes the two boxes when a place is chosen", async () => {
    const spy = vi.fn();
    render(<Live spy={spy} placePicker={FakePicker} />);
    const location = screen.getByRole("region", { name: "Location" });
    await userEvent.click(within(location).getByRole("button", { name: "Pick place" }));
    expect(spy).toHaveBeenCalledWith("latitude", "12.847012");
    expect(spy).toHaveBeenCalledWith("longitude", "80.2271");
    expect(screen.getByLabelText(/Latitude/)).toHaveValue("12.847012");
    expect(screen.getByLabelText(/Longitude/)).toHaveValue("80.2271");
    // A place with no address writes only the point: the locality and the address the admin typed are left alone.
    expect(spy).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText(/Locality/)).toHaveValue("OMR");
    expect(screen.getByLabelText(/Address/)).toHaveValue("Old Mahabalipuram Road");
  });

  it("writes the full address of the chosen place into the Address box, so it is saved, and never the city", async () => {
    const spy = vi.fn();
    render(<Live spy={spy} placePicker={FakeAddressPicker} />);
    await userEvent.click(screen.getByRole("button", { name: "Pick address place" }));
    expect(spy).toHaveBeenCalledWith("address", "Kadaikulam, Madurai, Tamil Nadu, India");
    expect(screen.getByLabelText(/Address/)).toHaveValue("Kadaikulam, Madurai, Tamil Nadu, India");
    expect(spy).not.toHaveBeenCalledWith("city", expect.anything());
    expect(screen.getByLabelText(/City/)).toHaveValue("Chennai");
    expect(screen.getByLabelText(/Locality/)).toHaveValue("OMR");
  });

  it("offers the districts in the City box, and keeps a city saved earlier that is not one", async () => {
    render(<Live values={{ ...VALUES, city: "Thirupachur" }} />);
    const city = screen.getByLabelText(/City/);
    expect(city).toHaveValue("Thirupachur");
    expect(await optionTexts(city)).toEqual(["Not set", "Thirupachur", "Chennai", "Madurai"]);
  });

  it("leaves the typed boxes working after a pick", async () => {
    render(<Live placePicker={FakePicker} />);
    await userEvent.click(screen.getByRole("button", { name: "Pick place" }));
    const latitude = screen.getByLabelText(/Latitude/);
    await userEvent.clear(latitude);
    await userEvent.type(latitude, "12.9");
    expect(latitude).toHaveValue("12.9");
    expect(screen.getByLabelText(/Longitude/)).toHaveValue("80.2271");
  });

  it("switches the picker off while saving", () => {
    render(<Live placePicker={FakePicker} disabled />);
    expect(screen.getByRole("button", { name: "Pick place" })).toBeDisabled();
  });
});
