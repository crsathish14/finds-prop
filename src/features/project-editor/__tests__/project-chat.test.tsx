// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import { ProjectStart } from "../project-start.client";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/notify", () => ({ notify }));
vi.mock("@/features/analytics", () => ({ trackAnalyticsEvent: vi.fn() }));

const words = en.builderPortal.postProject;
const ai = words.ai;
const chatWords = ai.chat;
const noop = vi.fn();
const turn = vi.fn();
const report = vi.fn();
const deleteReports = vi.fn();

const done = (change: Record<string, unknown> = {}) => ({
  ok: true,
  data: {
    status: "ok",
    reply: "Nice. Is it an apartment, a villa or a plot?",
    values: { projectType: "residential", name: "Kadal Vista" },
    marks: ["projectType", "name"],
    asking: "propertyType",
    choices: ["apartment", "villa", "plot", "vacant_land"],
    complete: false,
    ...change,
  },
});

function open(withDelete = true) {
  renderWithMessages(
    <ProjectStart
      wizard={{
        project: null,
        actions: { create: noop, saveStep: noop, submit: noop, update: noop },
        listHref: "/builder/projects",
        editBase: "/builder/projects",
        mediaBaseUrl: "https://storage.example.test",
      }}
      fill={vi.fn()}
      textMin={20}
      textMax={8000}
      perDay={10}
      chat={{ turn, report, ...(withDelete ? { deleteReports } : {}) }}
    />,
  );
  fireEvent.click(screen.getByRole("radio", { name: new RegExp(ai.start.chat.title) }));
}

const say = async (text: string) => {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: en.ai.composer.send }));
  });
};

beforeEach(() => {
  vi.clearAllMocks();
  report.mockResolvedValue({ ok: true, data: { reportId: "r1" } });
  deleteReports.mockResolvedValue({ ok: true, data: { deleted: 1 } });
});

describe("IT-project-chat: the chat that fills a new project (builder posting plan PR 9)", () => {
  it("is not offered unless the page hands in the chat actions (flag off)", () => {
    renderWithMessages(
      <ProjectStart
        wizard={{
          project: null,
          actions: { create: noop, saveStep: noop, submit: noop, update: noop },
          listHref: "/builder/projects",
          editBase: "/builder/projects",
        }}
        fill={vi.fn()}
        textMin={20}
        textMax={8000}
        perDay={10}
      />,
    );
    expect(screen.queryByRole("radio", { name: new RegExp(ai.start.chat.title) })).toBeNull();
  });

  it("starts with the page's own greeting and nothing sent to the model", () => {
    open();
    expect(screen.getByText(chatWords.first)).toBeVisible();
    expect(turn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: chatWords.open })).toBeDisabled();
  });

  it("sends the message with a fresh key, shows the reply, the 'Check this' marks and the buttons", async () => {
    turn.mockResolvedValue(done());
    open();
    await say("Residential project Kadal Vista");
    expect(turn).toHaveBeenCalledTimes(1);
    const sent = turn.mock.calls[0]?.[0];
    expect(sent).toMatchObject({
      message: "Residential project Kadal Vista",
      history: [],
      touched: [],
    });
    expect(sent.chatId).toMatch(/^[0-9a-f-]{36}$/);
    expect(sent.messageKey).toMatch(/^[0-9a-f-]{36}$/);
    expect(await screen.findByText(done().data.reply)).toBeVisible();
    expect(screen.getByText(chatWords.understood)).toBeVisible();
    expect(screen.getAllByText(chatWords.checkThis).length).toBe(2);
    expect(screen.getByRole("button", { name: "Apartment" })).toBeVisible();
  });

  it("sends a tapped button as the next message, with the earlier messages and the boxes so far", async () => {
    turn.mockResolvedValueOnce(done());
    open();
    await say("Residential project Kadal Vista");
    await screen.findByRole("button", { name: "Apartment" });
    turn.mockResolvedValueOnce(
      done({
        reply: "Which district?",
        values: { propertyType: "apartment" },
        marks: ["propertyType"],
        asking: "city",
        choices: [],
      }),
    );
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Apartment" }));
    });
    const second = turn.mock.calls[1]?.[0];
    expect(second.message).toBe("Apartment");
    expect(second.history).toEqual([
      { role: "builder", text: "Residential project Kadal Vista" },
      { role: "ai", text: done().data.reply },
    ]);
    expect(second.values).toMatchObject({ name: "Kadal Vista", projectType: "residential" });
    expect(second.touched).toEqual(["projectType", "name"]);
    expect(await screen.findByText("Which district?")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Villa" })).toBeNull();
  });

  it("opens the steps with the boxes filled and marked 'Check this'", async () => {
    turn.mockResolvedValue(done());
    open();
    await say("Residential project Kadal Vista");
    await screen.findByText(done().data.reply);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: chatWords.open }));
    });
    expect(screen.getByText(ai.check.title)).toBeVisible();
    expect(screen.getByRole("radio", { name: /Residential/ })).toBeChecked();
  });

  it("takes a failed message out and gives the text back, calmly", async () => {
    turn.mockResolvedValue({ ok: true, data: { ...done().data, status: "failed", reply: "" } });
    open();
    await say("Kadal Vista");
    expect(await screen.findByText(chatWords.failed.title)).toBeVisible();
    expect(screen.getByRole("textbox")).toHaveValue("Kadal Vista");
    expect(screen.queryByText("Kadal Vista", { selector: "li *" })).toBeNull();
  });

  it("says when the chat or the day is used up, and stops the box", async () => {
    turn.mockResolvedValue({ ok: true, data: { ...done().data, status: "chat_full" } });
    open();
    await say("Kadal Vista");
    expect(await screen.findByText(chatWords.full.title)).toBeVisible();
    expect(screen.getByRole("textbox")).toBeDisabled();
    expect(screen.getByRole("button", { name: chatWords.open })).toBeDefined();
  });

  it("treats a rate limit from the action as the day's limit", async () => {
    turn.mockResolvedValue({ ok: false, code: "RATE_LIMITED", retryAfter: 60 });
    open();
    await say("Kadal Vista");
    expect(await screen.findByText(chatWords.limit.title)).toBeVisible();
  });

  it("shows the finished state when every box has an answer", async () => {
    turn.mockResolvedValue(done({ complete: true, asking: null, choices: [] }));
    open();
    await say("Residential project Kadal Vista");
    expect(await screen.findByText(chatWords.complete.title)).toBeVisible();
  });

  it("sends one turn at a time: a double press is one paid call", async () => {
    let finish: (value: unknown) => void = () => undefined;
    turn.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    open();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Kadal Vista" } });
    const send = screen.getByRole("button", { name: en.ai.composer.send });
    fireEvent.click(send);
    fireEvent.click(send);
    expect(turn).toHaveBeenCalledTimes(1);
    await act(async () => finish(done()));
  });

  it("reports a problem after the builder confirms, and lets them delete the report", async () => {
    turn.mockResolvedValue(done());
    open();
    await say("Residential project Kadal Vista");
    await screen.findByText(done().data.reply);
    fireEvent.click(screen.getByRole("button", { name: chatWords.report.button }));
    expect(report).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: chatWords.report.confirm }));
    });
    expect(report).toHaveBeenCalledTimes(1);
    const sent = report.mock.calls[0]?.[0];
    expect(sent.projectId).toBeNull();
    expect(sent.messages).toEqual([
      { role: "builder", text: "Residential project Kadal Vista" },
      { role: "ai", text: done().data.reply },
    ]);
    expect(sent.filled).toMatchObject({ name: "Kadal Vista", projectType: "residential" });
    await waitFor(() => expect(notify.success).toHaveBeenCalled());
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: chatWords.report.delete }));
    });
    expect(deleteReports).toHaveBeenCalledTimes(1);
  });

  it("has no 'Delete my report' for the admin, who has no such action", async () => {
    turn.mockResolvedValue(done());
    open(false);
    await say("Residential project Kadal Vista");
    await screen.findByText(done().data.reply);
    fireEvent.click(screen.getByRole("button", { name: chatWords.report.button }));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: chatWords.report.confirm }));
    });
    expect(screen.queryByRole("button", { name: chatWords.report.delete })).toBeNull();
  });
});
