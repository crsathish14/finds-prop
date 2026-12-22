// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import { BuilderProjects } from "../builder-projects.client";
import type { ProjectListRow } from "../view";

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify }));

const words = en.builderPortal.projects;
const BASE = "https://storage.example.test";
const PROJECT = "11111111-1111-4111-8111-111111111111";

const project = (id: string, extra: Partial<ProjectListRow> = {}): ProjectListRow => ({
  id,
  name: `Project ${id}`,
  slug: `project-${id}`,
  locality: "OMR Navalur",
  city: "Chennai",
  projectType: "residential",
  propertyType: "apartment",
  price: 7800000,
  priceType: "basic",
  updatedAt: "2026-12-01T08:00:00.000Z",
  cover: null,
  moderation: "approved",
  published: true,
  featured: false,
  ...extra,
});

const ROWS = [
  project("kadal-vista", {
    name: "Kadal Vista",
    slug: "kadal-vista",
    cover: `${PROJECT}/3f2a9c1b-front.jpg`,
    featured: true,
  }),
  project("kadal-courts", {
    name: "Kadal Courts",
    slug: "kadal-courts",
    locality: "OMR Siruseri",
    price: 8500,
    priceType: "per_sqft",
    moderation: "pending",
    published: false,
  }),
  project("kadal-bay", {
    name: "Kadal Bay",
    slug: "kadal-bay",
    locality: "Guindy",
    price: 9000000,
    priceType: "all_inclusive",
    moderation: "approved",
    published: false,
  }),
  project("nila-meadows", {
    name: "Nila Meadows",
    slug: "nila-meadows",
    locality: "Medavakkam",
    price: null,
    priceType: null,
    moderation: "rejected",
    published: false,
  }),
];

const deleteDraft = vi.fn();

function open(rows: ProjectListRow[] = ROWS) {
  renderWithMessages(<BuilderProjects rows={rows} deleteDraft={deleteDraft} mediaBaseUrl={BASE} />);
}

const DRAFTS = [
  project("draft-a", {
    name: "Kadal Haven",
    moderation: "draft",
    published: false,
    price: null,
    priceType: null,
    updatedAt: new Date().toISOString(),
  }),
  project("draft-b", {
    name: "",
    moderation: "draft",
    published: false,
    propertyType: null,
    projectType: null,
    price: null,
    priceType: null,
    // Saved about 80 days ago: the cleanup deletes it after 3 months.
    updatedAt: new Date(Date.now() - 80 * 86_400_000).toISOString(),
  }),
];

beforeEach(() => {
  vi.clearAllMocks();
  deleteDraft.mockResolvedValue({ ok: true, data: { projectId: "draft-a" } });
});

const rowOf = (name: string) => {
  const cell = screen.getAllByText(name, { selector: "span, a, p" })[0];
  const found = cell?.closest("tr");
  if (!found) throw new Error(`no row for ${name}`);
  return found;
};

describe("BuilderProjects: the builder's Projects page (S7-T03)", () => {
  it("shows the heading, the approval warning, Add project, the tabs with their counts and the line under the list", () => {
    open();
    expect(screen.getByRole("heading", { level: 1, name: words.title })).toBeVisible();
    expect(screen.getByText(words.reapproval.title)).toBeVisible();
    expect(screen.getByRole("link", { name: words.add })).toHaveAttribute(
      "href",
      "/builder/projects/new",
    );
    expect(screen.getByRole("tab", { name: /All/ })).toHaveTextContent("4");
    expect(screen.getByRole("tab", { name: /Pending/ })).toHaveTextContent("1");
    expect(screen.getByRole("tab", { name: /Approved/ })).toHaveTextContent("2");
    expect(screen.getByRole("tab", { name: /Rejected/ })).toHaveTextContent("1");
    expect(screen.getByRole("tab", { name: /Draft/ })).toHaveTextContent("0");
    expect(screen.getByText("4 projects")).toBeVisible();
  });

  it("has no Builder column and none of the admin's buttons", () => {
    open();
    expect(screen.queryByRole("columnheader", { name: words.columns.builder })).toBeNull();
    for (const word of ["Approve", "Reject", "Publish", "Unpublish", "Delete", "Feature"]) {
      expect(screen.queryByRole("button", { name: new RegExp(`^${word}`) })).toBeNull();
    }
  });

  it("shows each project's place, price with what it means and state, with Published, Unpublished and Featured badges", () => {
    open();
    const vista = within(rowOf("Kadal Vista"));
    expect(vista.getByText("OMR Navalur")).toBeVisible();
    expect(vista.getByText("₹78 L basic price")).toBeVisible();
    expect(vista.getByText("Approved")).toBeVisible();
    expect(vista.getByText(words.badges.published)).toBeVisible();
    expect(vista.getByText(words.badges.featured)).toBeVisible();
    const courts = within(rowOf("Kadal Courts"));
    expect(courts.getByText("Pending")).toBeVisible();
    expect(courts.getByText("₹8,500 per sq ft")).toBeVisible();
    expect(courts.queryByText(words.badges.published)).toBeNull();
    const bay = within(rowOf("Kadal Bay"));
    expect(bay.getByText(words.badges.unpublished)).toBeVisible();
    expect(bay.getByText("₹90 L all inclusive")).toBeVisible();
    // A project with no price says so; a rejected one has no Published badge.
    const meadows = within(rowOf("Nila Meadows"));
    expect(meadows.getByText(words.noPrice)).toBeVisible();
    expect(meadows.getByText("Rejected")).toBeVisible();
  });

  it("gives every project an Edit link to its page, and View live only to one that is approved and published", () => {
    open();
    expect(screen.getAllByRole("link", { name: /^Edit / })).toHaveLength(4);
    expect(screen.getByRole("link", { name: "Edit Kadal Vista" })).toHaveAttribute(
      "href",
      "/builder/projects/kadal-vista",
    );
    const live = screen.getAllByRole("link", { name: /^View live/ });
    expect(live).toHaveLength(1);
    expect(live[0]).toHaveAttribute("href", "/projects/kadal-vista");
  });

  it("shows the cover from the media bucket when there is one", () => {
    open();
    const image = within(rowOf("Kadal Vista")).getByRole("img", {
      name: "Cover picture of Kadal Vista",
    });
    // Next serves the picture through its own address, with the bucket's address inside it.
    expect(decodeURIComponent(image.getAttribute("src") ?? "")).toContain(
      `${BASE}/storage/v1/object/public/project-media/${PROJECT}/3f2a9c1b-front.jpg`,
    );
    expect(
      within(rowOf("Kadal Courts")).queryByRole("img", { name: "Cover picture of Kadal Courts" }),
    ).toBeNull();
  });

  it("filters by the chosen tab and updates the line under the list", () => {
    open();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Pending/ }), { button: 0 });
    expect(screen.getByText("1 project")).toBeVisible();
    expect(screen.getAllByText("Kadal Courts", { selector: "span, a, p" }).length).toBeGreaterThan(
      0,
    );
    expect(screen.queryAllByText("Kadal Vista", { selector: "span, a, p" })).toHaveLength(0);
  });

  it("searches the name and the place, whatever the capitals", () => {
    open();
    const box = screen.getByRole("searchbox", { name: words.search });
    fireEvent.change(box, { target: { value: "guindy" } });
    expect(screen.getByText("1 project")).toBeVisible();
    expect(screen.getAllByText("Kadal Bay", { selector: "span, a, p" }).length).toBeGreaterThan(0);
    fireEvent.change(box, { target: { value: "KADAL" } });
    expect(screen.getByText("3 projects")).toBeVisible();
  });

  it("says nothing matched when a filter hides every project, not that there are none", () => {
    open();
    fireEvent.change(screen.getByRole("searchbox", { name: words.search }), {
      target: { value: "zzz" },
    });
    expect(screen.getByText(words.noMatch.title)).toBeVisible();
    expect(screen.queryByText(words.empty.title)).toBeNull();
  });

  it("invites the builder to add their first project when they have none", () => {
    open([]);
    expect(screen.getByText(words.empty.title)).toBeVisible();
    expect(screen.getByText(words.empty.text)).toBeVisible();
  });

  it("keeps drafts out of All and its count, and shows them in a card on top: name, place, days left, Continue", () => {
    open([...ROWS, ...DRAFTS]);
    expect(screen.getByRole("tab", { name: /All/ })).toHaveTextContent("4");
    expect(screen.getByRole("tab", { name: /Drafts/ })).toHaveTextContent("2");
    expect(
      screen.getByRole("heading", { name: en.builderPortal.postProject.drafts.heading }),
    ).toBeVisible();
    expect(screen.getByText("Residential · Apartment · OMR Navalur, Chennai")).toBeVisible();
    // A draft with no name yet is called Untitled project.
    expect(
      screen.getAllByText(en.builderPortal.postProject.drafts.untitled).length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/days? left/).length).toBe(2);
    expect(screen.getByRole("link", { name: /^Continue Kadal Haven/ })).toHaveAttribute(
      "href",
      "/builder/projects/draft-a",
    );
    expect(screen.getByText("4 projects")).toBeVisible();
  });

  it("lists the drafts under the Drafts tab with Continue and Delete draft, and says so when there are none", () => {
    open([...ROWS, ...DRAFTS]);
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Drafts/ }), { button: 0 });
    expect(screen.getByText("2 projects")).toBeVisible();
    expect(screen.getAllByRole("link", { name: /^Continue / }).length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("heading", { name: en.builderPortal.postProject.drafts.heading }),
    ).toBeNull();
  });

  it("shows an empty Drafts tab with its own words", () => {
    open();
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Drafts/ }), { button: 0 });
    expect(screen.getByText(en.builderPortal.postProject.drafts.empty.title)).toBeVisible();
  });

  it("asks before it deletes a draft, then deletes it and reads the page again", async () => {
    open([...ROWS, ...DRAFTS]);
    fireEvent.click(
      screen.getAllByRole("button", { name: /^Delete draft Kadal Haven/ })[0] as HTMLElement,
    );
    expect(await screen.findByText(en.builderPortal.postProject.deleteDraft.title)).toBeVisible();
    expect(deleteDraft).not.toHaveBeenCalled();
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: en.builderPortal.postProject.deleteDraft.confirm,
      }),
    );
    await waitFor(() => expect(deleteDraft).toHaveBeenCalledWith({ projectId: "draft-a" }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(notify.success).toHaveBeenCalled();
  });

  it("says why a draft was not deleted and leaves the page as it is", async () => {
    deleteDraft.mockResolvedValue({ ok: false, code: "CONFLICT" });
    open([...ROWS, ...DRAFTS]);
    fireEvent.click(
      screen.getAllByRole("button", { name: /^Delete draft Kadal Haven/ })[0] as HTMLElement,
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: en.builderPortal.postProject.deleteDraft.confirm,
      }),
    );
    await waitFor(() => expect(notify.error).toHaveBeenCalled());
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("shows a state it does not know as Pending rather than failing", () => {
    open([project("odd", { name: "Odd One", moderation: "archived" })]);
    expect(within(rowOf("Odd One")).getByText("Pending")).toBeVisible();
  });
});
