import { z } from "zod";
import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import {
  OFFER_TYPES,
  PLOT_STATUSES,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  RERA_STATUSES,
  SALE_TYPES,
  VILLA_TYPES,
} from "./constants";
import { fillToolSchema } from "./ai-fill-schema";
import { EMPTY_PROJECT_VALUES, projectProblems } from "./form";
import { priceTypesFor, propertyTypesFor, statusFitsSaleType } from "./rules";
import { uuid } from "./schemas";

/**
 * The AI chat that fills a project (builder posting plan, PR 9, ADR-259): what is sent, what comes back, and the rules
 * that decide what to ask next. Pure, so the tests need no model. The rules decide what is missing and in what order
 * (`nextToAsk`); the model only turns that into a short question and reads the answer. The model never decides what is
 * required, never saves and never sends the project.
 */

/** Model calls in one chat (owner, 19 Dec 2026, decision 17). The rate limit `builder_ai_chat_turns` holds it. */
export const CHAT_CALLS_PER_CHAT = 30;
/** The longest message a builder may type, in characters. */
export const CHAT_MESSAGE_MAX = 1000;
/** The most earlier messages sent back with a turn (the server keeps no conversation). */
export const CHAT_HISTORY_MAX = 24;
/** The most the model may write back: a short reply and the boxes. */
export const CHAT_MAX_OUTPUT_TOKENS = 2500;
/** The longest reply shown, in characters. */
export const CHAT_REPLY_MAX = 600;
/** How long one turn may take before the call is given up (milliseconds). */
export const CHAT_TIME_LIMIT_MS = 45_000;
export const CHAT_PROMPT_VERSION = "builder-chat-2";
export const CHAT_TOOL_NAME = "reply_and_fill";

/**
 * The boxes the chat asks about, in the order it asks them: the steps' own order. Photos, floor plans, the brochure,
 * the contact phone and the long texts are not asked in chat (the steps take them).
 */
export const CHAT_ASK_ORDER = [
  "projectType",
  "propertyType",
  "offerType",
  "saleType",
  "plotStatus",
  "villaType",
  "name",
  "city",
  "locality",
  "price",
  "priceType",
  "areaMinSqft",
  "areaMaxSqft",
  "projectStatus",
  "possessionDate",
  "reraStatus",
  "reraNumber",
  "reraNotApplicableReason",
] as const satisfies readonly ProjectFieldName[];
export type ChatBox = (typeof CHAT_ASK_ORDER)[number];

/**
 * What the model returns: the same boxes as the pasted-text fill-in (so the same checks apply), a short reply, and the
 * box the reply asks about. Every box is `null` unless the builder said it.
 */
export const chatToolSchema = fillToolSchema.extend({
  reply: z.string().describe("Your short reply to the builder, in the builder's language."),
  asking: z
    .enum(CHAT_ASK_ORDER)
    .nullable()
    .describe("The box your reply asks about, or null when it asks nothing."),
});
export type ChatToolInput = z.infer<typeof chatToolSchema>;

const boxText = z.string().max(2000);
const boxList = z.array(z.union([z.string().max(200), z.number()])).max(40);

/**
 * One turn: the chat's random id, a key for this message (the same message sent twice is one turn), the message, the
 * earlier messages, the form's values as the page holds them, and the boxes the chat has filled so far. Nothing here
 * says who is asking or what a box is worth; the values are data and are read, never trusted.
 */
export const chatTurnSchema = z.object({
  chatId: uuid,
  messageKey: uuid,
  message: z
    .string({ error: "validation.required" })
    .trim()
    .min(1, { error: "validation.required" })
    .max(CHAT_MESSAGE_MAX, { error: "validation.tooLong" }),
  history: z
    .array(
      z.object({
        role: z.enum(["builder", "ai"]),
        text: z.string().max(CHAT_MESSAGE_MAX),
      }),
    )
    .max(CHAT_HISTORY_MAX),
  values: z.record(z.string().max(40), z.union([boxText, boxList])),
  touched: z.array(z.string().max(40)).max(60),
});
export type ChatTurnInput = z.infer<typeof chatTurnSchema>;

/** What the builder presses "Report a problem" with: the conversation as it was on screen and what the chat filled. */
export const reportProblemSchema = z.object({
  chatId: uuid,
  projectId: uuid.nullable(),
  messages: z
    .array(
      z.object({
        role: z.enum(["builder", "ai"]),
        text: z.string().max(2000),
      }),
    )
    .min(1)
    .max(60),
  filled: z.record(z.string().max(40), z.union([boxText, boxList])),
});
export type ReportProblemInput = z.infer<typeof reportProblemSchema>;

/** The answer to one turn. `reply` is plain text (no link, no markup) and may be empty; the page then uses its own words. */
export type ChatDone = {
  status: "ok" | "failed" | "chat_full" | "limit" | "blocked";
  reply: string;
  values: Partial<ProjectFieldValues>;
  marks: ProjectFieldName[];
  /** The box the reply asks about, when it is still missing after this turn's answer. */
  asking: ChatBox | null;
  /** The answers to show as buttons for `asking` (project type, property type and so on); empty when it is typed. */
  choices: readonly string[];
  /** Everything the chat asks has been answered: the page offers the review. */
  complete: boolean;
};

export const NO_CHAT_ANSWER = (status: ChatDone["status"]): ChatDone => ({
  status,
  reply: "",
  values: {},
  marks: [],
  asking: null,
  choices: [],
  complete: false,
});

// ---------------------------------------------------------------- the values

const KNOWN = new Set<string>(Object.keys(EMPTY_PROJECT_VALUES));

/**
 * The page's values as the form holds them, from what the browser sent: only boxes the form has, in the type the form
 * keeps them in; anything else is dropped. A box that was not sent is blank.
 */
export function readChatValues(raw: Readonly<Record<string, unknown>>): ProjectFieldValues {
  const values: Record<string, unknown> = { ...EMPTY_PROJECT_VALUES };
  for (const [name, given] of Object.entries(raw)) {
    if (!KNOWN.has(name)) continue;
    const kept = (EMPTY_PROJECT_VALUES as Record<string, unknown>)[name];
    if (Array.isArray(kept)) {
      if (!Array.isArray(given)) continue;
      values[name] =
        name === "bhkOptions"
          ? given.filter((one): one is number => typeof one === "number" && Number.isInteger(one))
          : given.filter((one): one is string => typeof one === "string");
    } else if (typeof given === "string") {
      values[name] = given;
    }
  }
  return values as ProjectFieldValues;
}

// ---------------------------------------------------------------- what to ask next

/**
 * The boxes the chat still has to ask, in the steps' order. Which boxes apply and which are missing come from the
 * form's own rules (`projectProblems`). RERA is asked once in plain words: a new project opens as "not applicable",
 * which is only a starting value, so until the chat has put an answer in that box (`touched`) the question is still
 * open.
 */
export function openBoxes(values: ProjectFieldValues, touched: readonly string[]): ChatBox[] {
  const problems = projectProblems(values, { needsBuilder: false });
  const open: ChatBox[] = [];
  for (const box of CHAT_ASK_ORDER) {
    if (box === "reraStatus") {
      const stillDefault =
        values.reraStatus === "not_applicable" && !touched.includes("reraStatus");
      if (values.reraStatus === "" || stillDefault) open.push(box);
    } else if (problems[box] !== undefined) {
      open.push(box);
    }
  }
  return open;
}

/** The first box still open, or null when the chat has asked everything. */
export function nextToAsk(values: ProjectFieldValues, touched: readonly string[]): ChatBox | null {
  return openBoxes(values, touched)[0] ?? null;
}

/** The answers that can be tapped for a box, or none when it is typed. Only options that fit the answers so far. */
export function choicesFor(box: ChatBox | null, values: ProjectFieldValues): readonly string[] {
  switch (box) {
    case "projectType":
      return PROJECT_TYPES;
    case "propertyType":
      return propertyTypesFor(values.projectType);
    case "offerType":
      return OFFER_TYPES;
    case "saleType":
      return SALE_TYPES;
    case "plotStatus":
      return PLOT_STATUSES;
    case "villaType":
      return VILLA_TYPES;
    case "priceType":
      return priceTypesFor(values.projectType, values.offerType);
    case "projectStatus":
      return PROJECT_STATUSES.filter((status) => statusFitsSaleType(status, values.saleType));
    case "reraStatus":
      return RERA_STATUSES;
    default:
      return [];
  }
}

/** A plain line about each box for the model: what to ask and what the allowed answers are. */
export const CHAT_BOX_HINTS: Readonly<Record<ChatBox, string>> = {
  projectType: "Is it a residential project (homes) or a commercial one (offices, shops)?",
  propertyType:
    "What is being sold or let: apartment, villa, plot, vacant land (residential), or flat, office, co-working (commercial)?",
  offerType: "Is it for sale or for rent?",
  saleType: "Is it a new project or a resale?",
  plotStatus: "For a plot: an investment plot, or ready to build?",
  villaType: "For a villa: duplex, row house or individual villa?",
  name: "What is the project's name?",
  city: "Which Tamil Nadu district is it in (Chennai, Coimbatore and so on)?",
  locality: "Which area or neighbourhood?",
  price: "The starting price (or the rent a month for a project for rent).",
  priceType:
    "What the price means: per square foot, basic price, all-inclusive price, or rent per month or per square foot.",
  areaMinSqft: "The smallest area, in square feet.",
  areaMaxSqft: "The largest area, in square feet.",
  projectStatus: "Is it a new launch, under construction, or ready to move in?",
  possessionDate: "The month the homes will be handed over.",
  reraStatus:
    "Is there a RERA registration number, has the builder applied and is waiting for the number, or does RERA not apply?",
  reraNumber: "The RERA registration number, exactly as written.",
  reraNotApplicableReason: "Why RERA does not apply.",
};
