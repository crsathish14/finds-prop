import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { answerNotice, nextNotice, setBuilderContact } = await import("../service");

// UT-buyer-interest-notice-rules (ADR-226): what the server passes on, and nothing while the setting is off.

const NOTICE = {
  kind: "project",
  key: "kadal-vista",
  name: "Kadal Vista",
  poster: "builder",
} as const;

function store() {
  return {
    next: vi.fn(async () => NOTICE),
    answer: vi.fn(async () => undefined),
    setContact: vi.fn(async (on: boolean) => on),
  };
}

describe("UT-buyer-interest-notice-rules", () => {
  it("asks the database while the setting is on", async () => {
    const fake = store();
    await expect(nextNotice(true, fake)).resolves.toEqual(NOTICE);
    expect(fake.next).toHaveBeenCalledTimes(1);
  });

  it("never shows a notice, nor asks, while the setting is off", async () => {
    const fake = store();
    await expect(nextNotice(false, fake)).resolves.toBeNull();
    expect(fake.next).not.toHaveBeenCalled();
  });

  it("keeps an answer and a setting change only while the setting is on", async () => {
    const fake = store();
    await expect(
      answerNotice(true, fake, { kind: "project", key: "kadal-vista", answer: "call_back" }),
    ).resolves.toEqual({ answered: true });
    await expect(setBuilderContact(true, fake, true)).resolves.toEqual({ on: true });
    await expect(
      answerNotice(false, fake, { kind: "project", key: "kadal-vista", answer: "not_now" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(setBuilderContact(false, fake, true)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(fake.answer).toHaveBeenCalledTimes(1);
    expect(fake.setContact).toHaveBeenCalledTimes(1);
  });
});
