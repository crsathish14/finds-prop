// @vitest-environment jsdom
import { act, fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithMessages } from "../../../../tests/render-intl";
import en from "@/i18n/messages/en.json";
import { AiProblemsBoard } from "../ai-problems-board.client";
import { AiUsageBoard, type AiUsageRow } from "../ai-usage-board.client";
import {
  blockBuilderSchema,
  problemFilterSchema,
  reviewProblemSchema,
  usageFilterSchema,
} from "../schemas";
import { toProblemViews, toUsageViews } from "../view";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
const notify = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/lib/notify", () => ({ notify }));

const problems = en.admin.aiProblems;
const usage = en.admin.aiUsage;
const ID = "00000000-0000-4000-a000-0000000000e1";

const report = {
  id: ID,
  createdAt: "2026-12-22T10:00:00.000Z",
  expiresAt: "2027-01-21T10:00:00.000Z",
  builderName: "Kadal Builders",
  projectName: null,
  projectId: null,
  messages: [
    { role: "builder" as const, text: "my number is [phone hidden]" },
    { role: "ai" as const, text: "Which area?" },
  ],
  filled: { name: "Kadal Vista", amenities: ["Pool", "Gym"] },
  adminNote: null,
  resolvedAt: null,
};

beforeEach(() => vi.clearAllMocks());

describe("UT-builder-ai-admin-input: what the two screens send and read", () => {
  it("reads a filter from the address and falls back to the default", () => {
    expect(problemFilterSchema.parse({ state: "all" }).state).toBe("all");
    expect(problemFilterSchema.parse({ state: "weird" }).state).toBe("open");
    expect(usageFilterSchema.parse({ hours: "168" }).hours).toBe(168);
    expect(usageFilterSchema.parse({ hours: "5" }).hours).toBe(24);
    expect(usageFilterSchema.parse({}).hours).toBe(24);
  });

  it("holds a note to its length and needs ids", () => {
    expect(reviewProblemSchema.safeParse({ id: ID, note: "ok", resolved: true }).success).toBe(
      true,
    );
    expect(
      reviewProblemSchema.safeParse({ id: ID, note: "a".repeat(1001), resolved: true }).success,
    ).toBe(false);
    expect(reviewProblemSchema.safeParse({ id: "x", note: "", resolved: false }).success).toBe(
      false,
    );
    expect(blockBuilderSchema.safeParse({ builderId: ID, blocked: true }).success).toBe(true);
  });

  it("leaves out a row that does not fit rather than showing it wrongly", () => {
    expect(toProblemViews([report, { id: 3 }])).toHaveLength(1);
    expect(toProblemViews("nothing")).toEqual([]);
    expect(toUsageViews([{ userId: 1 }])).toEqual([]);
  });
});

describe("IT-ai-problems-board: the super admin reads, resolves and deletes reports", () => {
  const actions = { review: vi.fn(), remove: vi.fn() };

  it("shows the saved chat, the boxes and when it is deleted", () => {
    renderWithMessages(<AiProblemsBoard reports={[report]} state="open" actions={actions} />);
    expect(screen.getByRole("heading", { name: problems.title })).toBeVisible();
    expect(screen.getByText("my number is [phone hidden]")).toBeVisible();
    expect(screen.getByText("Which area?")).toBeVisible();
    expect(screen.getByText("name: Kadal Vista")).toBeVisible();
    expect(screen.getByText("amenities: Pool, Gym")).toBeVisible();
  });

  it("says plainly when there is nothing to read", () => {
    renderWithMessages(<AiProblemsBoard reports={[]} state="open" actions={actions} />);
    expect(screen.getByText(problems.empty.open.title)).toBeVisible();
  });

  it("saves a note and marks it resolved", async () => {
    actions.review.mockResolvedValue({ ok: true, data: {} });
    renderWithMessages(<AiProblemsBoard reports={[report]} state="open" actions={actions} />);
    fireEvent.change(screen.getByLabelText(problems.note), {
      target: { value: "Fixed the prompt" },
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: problems.resolve }));
    });
    expect(actions.review).toHaveBeenCalledWith({
      id: ID,
      note: "Fixed the prompt",
      resolved: true,
    });
    expect(notify.success).toHaveBeenCalled();
    expect(router.refresh).toHaveBeenCalled();
  });

  it("asks before it deletes", async () => {
    actions.remove.mockResolvedValue({ ok: true, data: {} });
    renderWithMessages(<AiProblemsBoard reports={[report]} state="open" actions={actions} />);
    fireEvent.click(screen.getByRole("button", { name: problems.delete }));
    expect(actions.remove).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: problems.deleteDialog.confirm }));
    });
    expect(actions.remove).toHaveBeenCalledWith({ id: ID });
  });
});

describe("IT-ai-usage-board: the super admin sees numbers, reasons and can stop one builder", () => {
  const row: AiUsageRow = {
    userId: "00000000-0000-4000-a000-0000000000a1",
    builderId: "00000000-0000-4000-a000-0000000000b1",
    builderName: "Kadal Builders",
    calls: 44,
    fillCalls: 4,
    chatCalls: 40,
    chats: 2,
    inputTokens: 1000,
    cachedInputTokens: 0,
    outputTokens: 500,
    badEndings: 3,
    lastAt: "2026-12-22T10:00:00.000Z",
    busiestHour: 35,
    reasons: { chat_cap: 2, timeout: 1 },
    blocked: false,
    costUsd: 0.1234,
  };
  const actions = { block: vi.fn() };

  it("shows the calls, the cost as an estimate, the reasons and the busy-hour flag", () => {
    renderWithMessages(<AiUsageBoard rows={[row]} hours={24} actions={actions} />);
    expect(screen.getByText("Kadal Builders")).toBeVisible();
    expect(screen.getByText("44")).toBeVisible();
    expect(screen.getByText("$0.12")).toBeVisible();
    expect(screen.getByText(`${usage.reasons.chat_cap} · 2`)).toBeVisible();
    expect(screen.getByText(usage.busy.replace("{count}", "30"))).toBeVisible();
    expect(
      screen.getByText(usage.splitValue.replace("{fills}", "4").replace("{chats}", "2")),
    ).toBeVisible();
  });

  it("stops the AI for a builder", async () => {
    actions.block.mockResolvedValue({ ok: true, data: {} });
    renderWithMessages(<AiUsageBoard rows={[row]} hours={24} actions={actions} />);
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: usage.block }));
    });
    expect(actions.block).toHaveBeenCalledWith({ builderId: row.builderId, blocked: true });
  });

  it("lets a blocked builder back", async () => {
    actions.block.mockResolvedValue({ ok: true, data: {} });
    renderWithMessages(
      <AiUsageBoard rows={[{ ...row, blocked: true }]} hours={168} actions={actions} />,
    );
    expect(screen.getByText(usage.blocked)).toBeVisible();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: usage.unblock }));
    });
    expect(actions.block).toHaveBeenCalledWith({ builderId: row.builderId, blocked: false });
  });

  it("says plainly when nobody used it", () => {
    renderWithMessages(<AiUsageBoard rows={[]} hours={24} actions={actions} />);
    expect(screen.getByText(usage.empty.title)).toBeVisible();
  });
});
