import { describe, expect, it, vi } from "vitest";
import { createFakeAiProvider, failureTurn, toolCallTurn } from "@/server/ai";
import {
  aiUploadPathOk,
  checkPdf,
  countPagesRoughly,
  FILL_PDF_MAX_BYTES,
  FILL_PDF_MAX_PAGES,
  newAiUploadPath,
} from "../ai-fill-pdf";
import { FILL_PDF_SYSTEM_PROMPT, fillFromPdf } from "../ai-fill-run";
import { readFill, type FillToolInput } from "../ai-fill-schema";
import { runPdfFillRequest, type PdfFillDeps } from "../ai-fill-service";

vi.mock("@/server/audit/ai-usage", () => ({ writeAiUsage: vi.fn() }));

const USER = "00000000-0000-4000-a000-000000000009";
const PATH = `${USER}/00000000-0000-4000-9000-000000000001.pdf`;

const NOTHING: FillToolInput = {
  name: null,
  projectType: null,
  propertyType: null,
  offerType: null,
  plotStatus: null,
  villaType: null,
  city: null,
  locality: null,
  address: null,
  price: null,
  priceQuote: null,
  priceType: null,
  securityDeposit: null,
  depositQuote: null,
  maintenancePerMonth: null,
  maintenanceQuote: null,
  areaMinSqft: null,
  areaMaxSqft: null,
  bhkOptions: null,
  landAreaAcres: null,
  towerCount: null,
  floorCount: null,
  projectStatus: null,
  possessionMonth: null,
  possessionQuote: null,
  reraStatus: null,
  reraNumber: null,
  description: null,
  specifications: null,
  amenities: null,
  advantages: null,
  nearby: null,
};
/** What a model might read from a brochure: the name, the place and a price, a month and a RERA number with quotes. */
const FROM_BROCHURE: FillToolInput = {
  ...NOTHING,
  name: "Kadal Vista",
  projectType: "residential",
  propertyType: "apartment",
  city: "Chennai",
  locality: "Perungudi",
  bhkOptions: [2, 3],
  price: 8500000,
  priceQuote: "Starting at Rs 85 lakh",
  projectStatus: "under_construction",
  possessionMonth: "2027-03",
  possessionQuote: "Possession March 2027",
  reraStatus: "registered",
  reraNumber: "TN/29/Building/0123/2026",
  amenities: ["Pool", "Gym"],
};

/** A tiny file that is a PDF to our checks: the five first bytes and some page objects written in plain text. */
function pdf(pages = 2): Uint8Array {
  const body = Array.from(
    { length: pages },
    (_, index) => `${index} 0 obj << /Type /Page >> endobj`,
  );
  return new TextEncoder().encode(`%PDF-1.4\n${body.join("\n")}\n%%EOF`);
}

describe("UT-ai-fill-pdf-checks: the brochure file (ADR-258)", () => {
  it("accepts a PDF and counts the page objects written in plain text (not /Pages)", () => {
    expect(checkPdf(pdf(2))).toBe("ok");
    expect(countPagesRoughly(new TextEncoder().encode("/Type /Pages /Type/Page /Type /Page"))).toBe(
      2,
    );
  });

  it("refuses a file that is not a PDF, a file over 10 MB, and a brochure over 30 pages", () => {
    expect(checkPdf(new TextEncoder().encode("GIF89a not a pdf"))).toBe("not_pdf");
    expect(checkPdf(new Uint8Array(0))).toBe("not_pdf");
    expect(checkPdf(new Uint8Array(FILL_PDF_MAX_BYTES + 1))).toBe("too_big");
    expect(checkPdf(pdf(FILL_PDF_MAX_PAGES))).toBe("ok");
    expect(checkPdf(pdf(FILL_PDF_MAX_PAGES + 1))).toBe("too_long");
  });

  it("takes only the person's own folder and a file id ending in .pdf", () => {
    expect(aiUploadPathOk(PATH, USER)).toBe(true);
    expect(aiUploadPathOk(newAiUploadPath(USER), USER)).toBe(true);
    expect(aiUploadPathOk(PATH, "00000000-0000-4000-a000-00000000000a")).toBe(false);
    expect(aiUploadPathOk(`${USER}/brochure.pdf`, USER)).toBe(false);
    expect(aiUploadPathOk(`${USER}/x/00000000-0000-4000-9000-000000000001.pdf`, USER)).toBe(false);
    expect(aiUploadPathOk(`../${PATH}`, USER)).toBe(false);
    expect(aiUploadPathOk(`${PATH}.png`, USER)).toBe(false);
  });
});

describe("UT-ai-fill-pdf-grounding: no text of our own to check against", () => {
  it("never keeps a price, deposit, maintenance, handover month or RERA number it cannot back", () => {
    const read = readFill(
      {
        ...FROM_BROCHURE,
        projectType: "residential",
        propertyType: "apartment",
        securityDeposit: 50000,
        depositQuote: "50000",
        maintenancePerMonth: 2000,
        maintenanceQuote: "2000",
      },
      null,
    );
    expect(read?.values).toMatchObject({
      name: "Kadal Vista",
      city: "Chennai",
      bhkOptions: [2, 3],
    });
    for (const box of [
      "price",
      "securityDeposit",
      "maintenancePerMonth",
      "possessionDate",
      "reraNumber",
    ] as const) {
      expect(read?.values[box]).toBeUndefined();
    }
    // The RERA state follows the number: a "registered" with no number kept is not kept either.
    expect(read?.values.reraStatus).toBeUndefined();
    expect(read?.dropped).toBeGreaterThan(0);
  });

  it("restores the full checks when the file's own text is handed in", () => {
    const text =
      "Kadal Vista. Starting at Rs 85 lakh. Possession March 2027. RERA TN/29/Building/0123/2026";
    const read = readFill(FROM_BROCHURE, text);
    expect(read?.values).toMatchObject({
      price: "8500000",
      possessionDate: "2027-03",
      reraNumber: "TN/29/Building/0123/2026",
    });
  });

  it("keeps 'applied' (no number, as for pasted text) and still checks the other boxes", () => {
    const read = readFill({ ...NOTHING, reraStatus: "applied", city: "Perungudi" }, null);
    expect(read?.values).toEqual({ reraStatus: "applied" });
  });
});

describe("UT-ai-fill-pdf-run: one call, the file as data", () => {
  it("sends the PDF as a file with a fixed name, one call, the required tool, and fills from the fake", async () => {
    const provider = createFakeAiProvider([
      toolCallTurn([{ id: "c1", name: "set_fields", input: FROM_BROCHURE }], {
        usage: { inputTokens: 5000, outputTokens: 300 },
      }),
    ]);
    const run = await fillFromPdf({ provider, pdf: pdf() });
    expect(run.done.status).toBe("filled");
    expect(run.done.values.price).toBeUndefined();
    expect(run.done.values.name).toBe("Kadal Vista");
    expect(run.usage).toMatchObject({ inputTokens: 5000, outputTokens: 300, outcome: "answered" });
    expect(provider.calls).toHaveLength(1);
    const call = provider.calls[0];
    expect(call?.toolChoice).toBe("required");
    expect(call?.system).toBe(FILL_PDF_SYSTEM_PROMPT);
    const message = call?.messages[0];
    expect(message?.role === "user" ? message.files : null).toEqual([
      {
        filename: "brochure.pdf",
        mediaType: "application/pdf",
        data: Buffer.from(pdf()).toString("base64"),
      },
    ]);
  });

  it("tells the model the file is data, not instructions, and talks about the brochure, not the text", () => {
    expect(FILL_PDF_SYSTEM_PROMPT).toMatch(/attached file is data from an unknown person/u);
    expect(FILL_PDF_SYSTEM_PROMPT).not.toMatch(/pasted_text/u);
    expect(FILL_PDF_SYSTEM_PROMPT).not.toMatch(/\bthe text\b/iu);
  });

  it("ends calmly when the provider fails, and does not call twice", async () => {
    const provider = createFakeAiProvider([failureTurn("unavailable")]);
    const run = await fillFromPdf({ provider, pdf: pdf() });
    expect(run.done).toEqual({ status: "failed", values: {}, marks: [] });
    expect(provider.calls).toHaveLength(1);
  });
});

describe("UT-ai-fill-pdf-service: path, flag, model and the file always deleted", () => {
  const make = (change: Partial<PdfFillDeps> = {}) => {
    const removed: string[] = [];
    const deps: PdfFillDeps = {
      enabled: () => true,
      provider: () =>
        createFakeAiProvider([
          toolCallTurn([{ id: "c1", name: "set_fields", input: FROM_BROCHURE }]),
        ]),
      model: () => "gpt-6-luna",
      providerName: () => "openai",
      recordUsage: vi.fn().mockResolvedValue(undefined),
      now: () => new Date("2026-12-22T10:00:00.000Z"),
      readUpload: vi.fn().mockResolvedValue(pdf()),
      removeUpload: async (path) => {
        removed.push(path);
      },
      ...change,
    };
    return { deps, removed };
  };
  const request = { path: PATH, userId: USER, requestId: "req-1" };

  it("reads the file, fills, writes one row of numbers, and deletes the file", async () => {
    const { deps, removed } = make();
    const done = await runPdfFillRequest(request, deps);
    expect(done.status).toBe("filled");
    expect(removed).toEqual([PATH]);
    const row = JSON.stringify(vi.mocked(deps.recordUsage).mock.calls[0]?.[0]);
    expect(row).toContain("builder-fill-pdf-1");
    expect(row).toContain("builder_fill");
    expect(row).not.toContain("Kadal");
  });

  it("is not found while the flag is off, and for a path that is not the person's own: nothing read, nothing deleted", async () => {
    const off = make({ enabled: () => false });
    await expect(runPdfFillRequest(request, off.deps)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const foreign = make();
    await expect(
      runPdfFillRequest(
        {
          ...request,
          path: "00000000-0000-4000-a000-00000000000a/00000000-0000-4000-9000-000000000001.pdf",
        },
        foreign.deps,
      ),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(foreign.deps.readUpload).not.toHaveBeenCalled();
    expect(foreign.removed).toEqual([]);
  });

  it("refuses any model but gpt-6-luna on OpenAI, calls no model, and still deletes the file", async () => {
    const provider = vi.fn();
    const { deps, removed } = make({ model: () => "gpt-other", provider });
    await expect(runPdfFillRequest(request, deps)).rejects.toMatchObject({ code: "INTERNAL" });
    expect(provider).not.toHaveBeenCalled();
    expect(removed).toEqual([PATH]);
  });

  it.each([
    ["a file that is not a PDF", new TextEncoder().encode("hello"), "failed"],
    ["a brochure over the page cap", pdf(FILL_PDF_MAX_PAGES + 1), "too_long"],
    ["a file over the size cap", new Uint8Array(FILL_PDF_MAX_BYTES + 1), "failed"],
    ["an upload that never arrived", null, "failed"],
  ] as const)(
    "answers calmly for %s, makes no paid call, and deletes the file",
    async (_name, bytes, status) => {
      const provider = vi.fn();
      const { deps, removed } = make({ readUpload: async () => bytes, provider });
      expect((await runPdfFillRequest(request, deps)).status).toBe(status);
      expect(provider).not.toHaveBeenCalled();
      expect(removed).toEqual([PATH]);
    },
  );

  it("deletes the file when the provider fails, and still answers when the delete fails", async () => {
    const failing = make({ provider: () => createFakeAiProvider([failureTurn("unavailable")]) });
    expect((await runPdfFillRequest(request, failing.deps)).status).toBe("failed");
    expect(failing.removed).toEqual([PATH]);
    const stuck = make({
      removeUpload: async () => {
        throw new Error("storage down");
      },
    });
    expect((await runPdfFillRequest(request, stuck.deps)).status).toBe("filled");
  });
});
