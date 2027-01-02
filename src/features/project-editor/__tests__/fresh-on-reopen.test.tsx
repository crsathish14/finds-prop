// @vitest-environment jsdom
import { act, fireEvent, render as mount, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { Activity, StrictMode, useEffect, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import en from "@/i18n/messages/en.json";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import { FreshOnReopen } from "../fresh-on-reopen.client";
import { ProjectStart } from "../project-start.client";
import { ProjectWizard, type WizardActions } from "../project-wizard.client";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));

const words = en.builderPortal.postProject;
const start = words.ai.start;
const PROJECT = "00000000-0000-4000-a000-000000000002";

const FILLED: Partial<ProjectFieldValues> = {
  projectType: "residential",
  propertyType: "apartment",
  offerType: "sale",
  saleType: "new",
  name: "Kadal Vista",
  city: "Chennai",
  locality: "OMR Navalur",
};
const MARKS = Object.keys(FILLED) as ProjectFieldName[];

const actions = {
  create: vi.fn(),
  saveStep: vi.fn(),
  submit: vi.fn(),
  saveAdmin: vi.fn(),
  update: vi.fn(),
} satisfies WizardActions;

const wizardProps = {
  actions,
  listHref: "/builder/projects",
  editBase: "/builder/projects",
  mediaBaseUrl: "https://storage.example.test",
};

/**
 * What Next.js does with `cacheComponents` on: the page the person leaves is not unmounted, it is hidden with
 * `<Activity>` and shown again as it was. The page is a stand-in for the route (the real one cannot run here).
 */
function render(page: (mode: "visible" | "hidden") => ReactNode) {
  const shell = (mode: "visible" | "hidden") => (
    <NextIntlClientProvider locale="en" messages={en}>
      <TooltipProvider>
        <Activity mode={mode}>{page(mode)}</Activity>
      </TooltipProvider>
    </NextIntlClientProvider>
  );
  const view = mount(shell("visible"));
  const set = async (mode: "visible" | "hidden") => {
    await act(async () => {
      view.rerender(shell(mode));
    });
  };
  return {
    /** The person leaves the page (a link, Back, Save and exit): it stays in memory, hidden. */
    leave: async () => {
      await set("hidden");
      // A real visit lasts longer than the same moment; the component tells a hide from React's development check by time.
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 5));
      });
    },
    /** The person opens the page again. */
    comeBack: () => set("visible"),
  };
}

const press = async (name: string | RegExp) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/builder/projects/new");
  actions.create.mockResolvedValue({
    ok: true,
    data: {
      projectId: PROJECT,
      slug: "kadal-vista-chennai",
      previousSlug: null,
      moderation: "draft",
      previousModeration: null,
    },
  });
  actions.saveStep.mockResolvedValue({ ok: true, data: {} });
});

describe("IT-fresh-on-reopen: a page opened again starts again (ADR-256, Part 5)", () => {
  it("shows the start choices again after Fill step by step was chosen and the page was left", async () => {
    const page = render(() => (
      <ProjectStart
        wizard={{ ...wizardProps, project: null }}
        fill={vi.fn()}
        textMin={20}
        textMax={8000}
        perDay={10}
      />
    ));
    await press(start.continue);
    expect(screen.getByRole("heading", { name: words.type.title })).toBeVisible();

    await page.leave();
    await page.comeBack();

    expect(screen.getByRole("heading", { name: start.title })).toBeVisible();
    expect(screen.queryByRole("heading", { name: words.type.title })).toBeNull();
  });

  it("forgets the old answers, the step and the choice made in the start screen", async () => {
    const page = render(() => (
      <ProjectStart
        wizard={{ ...wizardProps, project: null }}
        fill={vi.fn()}
        textMin={20}
        textMax={8000}
        perDay={10}
      />
    ));
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(start.paste.title) }));
    fireEvent.change(screen.getByLabelText(start.paste.label), {
      target: { value: "A gated community near the sea, three towers." },
    });
    await page.leave();
    await page.comeBack();
    expect(screen.getByRole("radio", { name: new RegExp(start.steps.title) })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: new RegExp(start.paste.title) }));
    expect(screen.getByLabelText(start.paste.label)).toHaveValue("");
  });

  it("makes the next new project with a new key, not the first project's draft again", async () => {
    const page = render(() => (
      <ProjectWizard {...wizardProps} project={null} initialValues={FILLED} checkThis={MARKS} />
    ));
    await press(words.buttons.continue);
    await press(words.buttons.continue);
    expect(actions.create).toHaveBeenCalledTimes(1);

    await page.leave();
    await page.comeBack();
    // The wizard starts at the first step again.
    expect(screen.getByRole("heading", { name: words.type.title })).toBeVisible();
    await press(words.buttons.continue);
    await press(words.buttons.continue);

    expect(actions.create).toHaveBeenCalledTimes(2);
    const [first, second] = actions.create.mock.calls.map(
      (call) => (call[0] as { idempotencyKey: string }).idempotencyKey,
    );
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).not.toBe(first);
  });

  it("keeps the steps of one visit: Continue and Back do not start the wizard again", async () => {
    render(() => (
      <ProjectWizard {...wizardProps} project={null} initialValues={FILLED} checkThis={MARKS} />
    ));
    await press(words.buttons.continue);
    // Still in this visit: the second step is open (the first Continue moved on; nothing was reset).
    expect(screen.queryByRole("heading", { name: words.type.title })).toBeNull();
    await press(words.buttons.back);
    expect(screen.getByRole("heading", { name: words.type.title })).toBeVisible();
  });

  it("does not start again on the first mount in React's development check (which would lose the AI's answers)", async () => {
    const mounts = vi.fn();
    function Probe() {
      useEffect(() => {
        mounts();
      }, []);
      return null;
    }
    mount(
      <StrictMode>
        <FreshOnReopen>
          <Probe />
        </FreshOnReopen>
      </StrictMode>,
    );
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
    // The development check runs the effect twice for one mount; a restart would make it four.
    expect(mounts).toHaveBeenCalledTimes(2);
  });
});
