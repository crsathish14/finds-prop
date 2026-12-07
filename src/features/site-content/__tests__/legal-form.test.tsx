// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import type { ActionResult } from "@/types/action";
import type { LegalFormProps } from "../legal-form.client";

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/notify", () => ({ notify: toast }));

const { LegalForm } = await import("../legal-form.client");

const DOCUMENT = {
  summary: "What we collect.",
  sections: [
    {
      heading: "Who we are",
      blocks: [{ type: "paragraph" as const, text: "We help people find homes." }],
    },
    { heading: "What we collect", blocks: [{ type: "list" as const, items: ["Phone", "Email"] }] },
  ],
};

const ok: ActionResult<unknown> = {
  ok: true,
  data: { kind: "privacy", published: false, version: null },
};

function open(
  options: {
    save?: LegalFormProps["save"];
    initial?: Partial<LegalFormProps["initial"]>;
    kind?: LegalFormProps["kind"];
  } = {},
) {
  const save = options.save ?? vi.fn().mockResolvedValue(ok);
  renderWithMessages(
    <LegalForm
      kind={options.kind ?? "privacy"}
      initial={{
        document: DOCUMENT,
        hasUnpublishedChanges: false,
        published: null,
        ...options.initial,
      }}
      save={save}
    />,
  );
  return save as Mock;
}

const box = () => screen.getByRole("textbox", { name: /Page text/ }) as HTMLTextAreaElement;

/** Replaces everything in the box with the given text (a paste, so no key is read as a command). */
async function paste(text: string) {
  await userEvent.clear(box());
  await userEvent.click(box());
  await userEvent.paste(text);
}

beforeEach(() => vi.clearAllMocks());

describe("UT-legal-form-screen: the Privacy Policy and Terms of Use pages (ADR-151, part C; ADR-240)", () => {
  it("opens on the saved text written as Markdown, under the right heading, with the eight tabs", () => {
    open();
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeInTheDocument();
    expect(box().value).toBe(
      "What we collect.\n\n## Who we are\n\nWe help people find homes.\n\n## What we collect\n\n- Phone\n- Email\n",
    );
    const nav = screen.getByRole("navigation", { name: "Site content" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toContain("/admin/terms");
    expect(within(nav).getByRole("link", { name: "Privacy Policy" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("draws the preview with the numbered sections", () => {
    open();
    expect(screen.getByRole("heading", { level: 3, name: "1. Who we are" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 3, name: "2. What we collect" }),
    ).toBeInTheDocument();
  });

  it("is the Terms of Use page when asked", () => {
    open({ kind: "terms" });
    expect(screen.getByRole("heading", { level: 1, name: "Terms of Use" })).toBeInTheDocument();
  });

  it("is the Refund policy page when asked, with its own tab marked as the current page", async () => {
    const save = open({ kind: "refund" });
    expect(screen.getByRole("heading", { level: 1, name: "Refund policy" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Site content" });
    expect(within(nav).getByRole("link", { name: "Refund policy" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Refund policy" })).toHaveAttribute(
      "href",
      "/admin/refund",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ kind: "refund", publish: false });
  });

  it("says what visitors read: the placeholder, the live version, or unpublished changes", () => {
    open();
    expect(screen.getByText(/Visitors see the placeholder text/)).toBeInTheDocument();
  });

  it("says the live version and date when there is one", () => {
    open({ initial: { published: { updated: "2026-11-22", version: "3" } } });
    expect(screen.getByText("Live now: version 3, last updated 2026-11-22.")).toBeInTheDocument();
  });

  it("warns when a saved draft has not been published", () => {
    open({
      initial: { hasUnpublishedChanges: true, published: { updated: "2026-11-22", version: "3" } },
    });
    expect(screen.getByText(/saved changes that visitors cannot see yet/)).toBeInTheDocument();
  });

  it("saves a draft made from the pasted text, with the anchors made from the headings", async () => {
    const save = open();
    await paste("A new summary.\n\n## Your choices\n\nWrite to us.\n\n## What we keep\n\n- Phone");
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0]).toEqual({
      kind: "privacy",
      publish: false,
      summary: "A new summary.",
      sections: [
        {
          id: "your-choices",
          heading: "Your choices",
          blocks: [{ type: "paragraph", text: "Write to us." }],
        },
        {
          id: "what-we-keep",
          heading: "What we keep",
          blocks: [{ type: "list", items: ["Phone"] }],
        },
      ],
    });
    expect(toast.success).toHaveBeenCalledWith("Draft saved", {
      description: "Visitors still read the live version.",
    });
    expect(router.refresh).toHaveBeenCalled();
  });

  it("publishes with its own words and sends publish: true", async () => {
    const save = open();
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0]).toMatchObject({ publish: true });
    expect(toast.success).toHaveBeenCalledWith("Published", {
      description: "The new text is live on the public site.",
    });
  });

  it("never lets a second Publish through while one is pending", async () => {
    let finish: (value: ActionResult<unknown>) => void = () => undefined;
    const save = open({ save: vi.fn(() => new Promise((resolve) => (finish = resolve))) });
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    // The busy button now says Saving and is off, so a second press does nothing.
    const busy = screen.getByRole("button", { name: "Saving" });
    await userEvent.click(busy);
    expect(save).toHaveBeenCalledTimes(1);
    finish(ok);
    await waitFor(() => expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled());
  });

  it("lists what the reading changed, and still lets the admin save", async () => {
    open();
    await paste("We **never** sell your details.\n\n## Who we are\n\n> A quote.");
    expect(
      await screen.findByText(/1 bold, italic or code marks were taken off/),
    ).toBeInTheDocument();
    expect(screen.getByText(/a quote was made a normal paragraph/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
  });

  it("lists what stops a save and turns Save draft and Publish off until it is fixed", async () => {
    const save = open();
    await paste("## Who we are\n\n## What we keep\n");
    expect(
      await screen.findByText("Write one short summary paragraph before the first ## heading."),
    ).toBeInTheDocument();
    expect(screen.getByText("Line 1: this heading has nothing under it.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
    expect(save).not.toHaveBeenCalled();
  });

  it("turns the buttons off for an empty box", async () => {
    open();
    await userEvent.clear(box());
    expect(await screen.findByText(/Nothing to show yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
  });

  it("puts the server's problems on the page and says which part they are about", async () => {
    open({
      save: vi.fn().mockResolvedValue({
        ok: false,
        code: "VALIDATION",
        fieldErrors: {
          summary: [{ key: "validation.required" }],
          "sections.1.blocks.0.items": [{ key: "validation.required" }],
        },
      }),
    });
    await userEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByText("The text was not saved")).toBeInTheDocument();
    expect(screen.getAllByText(/The summary: This field is required\./).length).toBeGreaterThan(0);
    expect(
      screen.getAllByText(/Section 2, What we collect: This field is required\./).length,
    ).toBeGreaterThan(0);
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("says a failure that has no box in a toast", async () => {
    open({ save: vi.fn().mockResolvedValue({ ok: false, code: "INTERNAL" }) });
    await userEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
  });

  it("puts the box back to what was loaded when the admin discards", async () => {
    open();
    const before = box().value;
    await userEvent.click(box());
    await userEvent.paste(" Extra");
    expect(box().value).not.toBe(before);
    await userEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(box().value).toBe(before);
  });

  it("copies the AI prompt", async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole("button", { name: "Copy the AI prompt" }));
    expect(await screen.findByText("Prompt copied.")).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toContain("Rewrite the policy below as Markdown");
  });
});
