// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import type { AdFormActions } from "../ad-forms-panel.client";
import { deleteAdForm, saveAdForm, type AdFormStore } from "../ad-form-service";
import { sourceKey } from "../format";
import { deleteAdFormSchema, saveAdFormSchema } from "../schemas";
import { toAdFormViews, toLeadViews, type AdFormView } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: toast }));

const { AdFormsPanel } = await import("../ad-forms-panel.client");

const words = en.admin.leads.adForms;
const PROJECT = "00000000-0000-4000-8000-000000000002";
const FORM = "00000000-0000-4000-8000-0000000000f1";

const VALID = {
  platform: "google",
  formId: " 40000000001 ",
  projectId: PROJECT,
  label: "",
  active: true,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("UT-ad-form-schema: what the Link a form drawer sends (ADR-229)", () => {
  it("trims the form id and drops an empty name", () => {
    expect(saveAdFormSchema.parse(VALID)).toEqual({
      platform: "google",
      formId: "40000000001",
      projectId: PROJECT,
      active: true,
    });
  });

  it.each([
    ["another platform", { platform: "linkedin" }, "platform", "validation.invalid"],
    ["no form id", { formId: "  " }, "formId", "validation.required"],
    ["a form id with spaces", { formId: "40 00" }, "formId", "validation.adFormId"],
    ["no project", { projectId: "" }, "projectId", "validation.required"],
    ["a name too long", { label: "x".repeat(121) }, "label", "validation.tooLong"],
  ])("refuses %s", (_label, change, field, key) => {
    const result = saveAdFormSchema.safeParse({ ...VALID, ...change });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => [issue.path[0], issue.message])).toEqual([
      [field, key],
    ]);
  });

  it("needs a link id to remove", () => {
    expect(deleteAdFormSchema.safeParse({ id: "nope" }).success).toBe(false);
  });
});

function store(answer: { id: string | null; error: { code?: string } | null }): AdFormStore {
  return {
    insert: vi.fn(async () => answer),
    update: vi.fn(async () => answer),
    remove: vi.fn(async () => answer),
  };
}

describe("UT-ad-form-service: linking forms (ADR-229)", () => {
  const input = saveAdFormSchema.parse(VALID);

  it("adds a new link, and changes one with an id", async () => {
    const fresh = store({ id: FORM, error: null });
    await expect(saveAdForm(fresh, input)).resolves.toEqual({ adFormId: FORM });
    expect(fresh.insert).toHaveBeenCalledWith(input);
    const changed = store({ id: FORM, error: null });
    await saveAdForm(changed, { ...input, id: FORM });
    expect(changed.update).toHaveBeenCalledWith(FORM, { ...input, id: FORM });
  });

  it("says a form already linked on the form id", async () => {
    await expect(
      saveAdForm(store({ id: null, error: { code: "23505" } }), input),
    ).rejects.toMatchObject({
      code: "VALIDATION",
      fieldErrors: { formId: [{ key: "validation.adFormTaken" }] },
    });
  });

  it("answers NOT_FOUND for a link that is gone, and FORBIDDEN for anyone but the admin", async () => {
    await expect(
      saveAdForm(store({ id: null, error: null }), { ...input, id: FORM }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      deleteAdForm(store({ id: null, error: { code: "42501" } }), { id: FORM }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(deleteAdForm(store({ id: FORM, error: null }), { id: FORM })).resolves.toEqual({
      adFormId: FORM,
    });
  });
});

describe("UT-ad-form-views: links and automatic sources (ADR-229)", () => {
  it("reads the links and leaves out an unknown platform", () => {
    const row = {
      id: FORM,
      platform: "google",
      form_id: "40000000001",
      project_id: PROJECT,
      label: null,
      active: true,
      created_at: "2026-12-01T08:00:00Z",
      projects: { name: "Kadal Vista" },
    };
    expect(toAdFormViews([row, { ...row, id: "x", platform: "tiktok" }])).toEqual({
      forms: [
        {
          id: FORM,
          platform: "google",
          formId: "40000000001",
          projectId: PROJECT,
          projectName: "Kadal Vista",
          label: null,
          active: true,
          createdAt: "2026-12-01T08:00:00Z",
        },
      ],
      skipped: 1,
    });
  });

  it("marks a sent lead Meta or Google sent by itself as automatic", () => {
    const lead = {
      id: "l",
      project_id: PROJECT,
      kind: "enquiry",
      name: "Ravi",
      phone: "919876543210",
      email: null,
      message: null,
      visit_date: null,
      status: "new",
      created_at: "2026-12-01T08:00:00Z",
      projects: { name: "Kadal Vista" },
    };
    const views = toLeadViews([
      { ...lead, lead_inbox: [{ source: "meta_ad", campaign: null, origin: "meta" }] },
      { ...lead, id: "m", lead_inbox: [{ source: "meta_ad", campaign: null, origin: "manual" }] },
    ]).leads;
    expect(views.map((view) => view.automatic)).toEqual([true, false]);
    expect(sourceKey("meta_ad", true)).toBe("metaAdAuto");
    expect(sourceKey("google_ad", true)).toBe("googleAdAuto");
    expect(sourceKey("meta_ad", false)).toBe("metaAd");
    expect(sourceKey("phone_call", true)).toBe("phoneCall");
  });
});

const link = (id: string, extra: Partial<AdFormView> = {}): AdFormView => ({
  id,
  platform: "meta",
  formId: `12345${id}`,
  projectId: PROJECT,
  projectName: "Kadal Vista",
  label: `Form ${id}`,
  active: true,
  createdAt: "2026-12-01T08:00:00Z",
  ...extra,
});

function adActions(extra: Partial<AdFormActions> = {}): AdFormActions {
  return {
    save: vi.fn(async () => ({ ok: true as const, data: { adFormId: FORM } })),
    remove: vi.fn(async (input) => ({ ok: true as const, data: { adFormId: input.id } })),
    ...extra,
  };
}

function panel(forms: AdFormView[] = [link("1")], given = adActions()) {
  renderWithMessages(
    <AdFormsPanel
      forms={forms}
      projects={[{ id: PROJECT, name: "Kadal Vista" }]}
      actions={given}
    />,
  );
  return given;
}

describe("UT-ad-forms-panel: the admin's Ad forms tab (ADR-229)", () => {
  it("lists each link with its platform, name, project and state", () => {
    panel([link("1"), link("2", { active: false, label: null, platform: "google" })]);
    const table = screen.getByRole("table", { name: words.table.caption });
    expect(within(table).getAllByText("Form 1").length).toBeGreaterThan(0);
    expect(within(table).getByText(words.platforms.google)).toBeInTheDocument();
    expect(within(table).getByText(words.off)).toBeInTheDocument();
    expect(screen.getByText("2 linked forms")).toBeInTheDocument();
  });

  it("says when nothing is linked yet", () => {
    panel([]);
    expect(screen.getByText(words.empty.title)).toBeInTheDocument();
  });

  it("links a form and reads the page again", async () => {
    const given = panel([]);
    fireEvent.click(screen.getByRole("button", { name: words.add }));
    fireEvent.change(screen.getByLabelText(new RegExp(words.form.formId)), {
      target: { value: "40000000001" },
    });
    // The drawn select changes through its hidden native box in tests; the project is the second one.
    const drawer = screen.getByRole("dialog", { name: words.form.addTitle });
    const project = drawer.querySelectorAll("select")[1];
    expect(project).toBeDefined();
    fireEvent.change(project as HTMLSelectElement, { target: { value: PROJECT } });
    fireEvent.click(screen.getByRole("button", { name: words.form.save }));
    await waitFor(() => expect(router.refresh).toHaveBeenCalled());
    expect(given.save).toHaveBeenCalledWith({
      platform: "google",
      formId: "40000000001",
      projectId: PROJECT,
      label: "",
      active: true,
    });
    expect(toast.success).toHaveBeenCalledWith(words.toast.saved);
  });

  it("puts the database's refusal next to the form id", async () => {
    panel(
      [link("1")],
      adActions({
        save: vi.fn(async () => ({
          ok: false as const,
          code: "VALIDATION" as const,
          message: "taken",
          fieldErrors: { formId: [{ key: "validation.adFormTaken" }] },
        })),
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: /^Edit/ }));
    fireEvent.click(screen.getByRole("button", { name: words.form.save }));
    expect(await screen.findByText(en.validation.adFormTaken)).toBeInTheDocument();
    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("asks before removing a link, naming the form and project", async () => {
    const given = panel();
    fireEvent.click(screen.getByRole("button", { name: /^Remove/ }));
    expect(
      screen.getByText(
        words.removeDialog.text.replace("{form}", "Form 1").replace("{project}", "Kadal Vista"),
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: words.removeDialog.confirm }));
    await waitFor(() => expect(given.remove).toHaveBeenCalledWith({ id: "1" }));
    expect(toast.success).toHaveBeenCalledWith(words.toast.removed);
  });
});
