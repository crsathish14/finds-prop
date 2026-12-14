import "server-only";
import { z } from "zod";
import { isProjectSlug } from "@/features/projects";
import { isShortId } from "@/lib/short-id";
import { requireSignIn } from "../tools/require-sign-in";
import { ToolRefusal, type AiChatTool, type AnyAiChatTool } from "../tools/types";
import { BUYER_NOTE_MAX_CHARACTERS, MOVE_IN_TIMES, noteIsSafe } from "./needs";
import type { BuyerMemoryStore } from "./store";

/**
 * The three memory tools (ADR-249), offered only to a signed-in customer who agreed to be remembered, while
 * `FLAG_AI_BUYER_MEMORY` is on. Each changes only that customer's own row, through their own session (the database's
 * functions act on `auth.uid()`); the model names nobody. Each is a write tool, so it runs alone in its round.
 *
 * - `note_not_for_me`: a home or project shown in this chat that the buyer said is not for them goes on the skipped
 *   list, so later searches show it lower.
 * - `note_buyer_need`: when they want to move in, and a short note about the family or the office (no names, no
 *   contact, nothing about pay or money: the code refuses one that has any).
 * - `forget_me`: deletes everything remembered; the chat then shows the fixed line "I've forgotten what you were looking
 *   for." (`ai.memory.forgotten`).
 */

export const BUYER_MEMORY_TOOL_NAMES = ["note_not_for_me", "note_buyer_need", "forget_me"] as const;

const notedSchema = z.object({ status: z.literal("noted") });

export const noteNotForMeInputSchema = z.object({
  homeId: z
    .string()
    .nullable()
    .describe("The homeId of the home, exactly as a result gave it; null for a project."),
  slug: z
    .string()
    .nullable()
    .describe("The slug of the project, exactly as a result gave it; null for a home."),
});
export type NoteNotForMeInput = z.infer<typeof noteNotForMeInputSchema>;

/** The listing key of the one home or project named, in the form the memory keeps; anything else is refused. */
function keyOf(input: NoteNotForMeInput): string {
  const homeId = input.homeId?.trim() ?? "";
  const slug = input.slug?.trim().toLowerCase() ?? "";
  if (homeId !== "" && slug === "" && isShortId(homeId)) return `home:${homeId}`;
  if (slug !== "" && homeId === "" && isProjectSlug(slug)) return `project:${slug}`;
  throw new ToolRefusal("invalid_input", ["homeId", "slug"]);
}

export const noteBuyerNeedInputSchema = z.object({
  moveIn: z
    .enum(MOVE_IN_TIMES)
    .nullable()
    .describe("When they want to move in, only when they said it; otherwise null."),
  note: z
    .string()
    .nullable()
    .describe(
      `A few words about the family or the office that help the search, such as "family of four, office in Guindy", or null. No names, no phone or email, nothing about pay, income or money. At most ${BUYER_NOTE_MAX_CHARACTERS} characters.`,
    ),
});
export type NoteBuyerNeedInput = z.infer<typeof noteBuyerNeedInputSchema>;

export const forgetMeInputSchema = z.object({
  what: z.enum(["everything"]).describe("Always everything: the whole memory is forgotten."),
});
export type ForgetMeInput = z.infer<typeof forgetMeInputSchema>;

export const forgetMeOutputSchema = z.object({ status: z.literal("forgotten") });

/** The three tools, each using the store of this request. */
export function createBuyerMemoryTools(
  store: () => Promise<BuyerMemoryStore>,
): readonly AnyAiChatTool[] {
  const noteNotForMe: AiChatTool<NoteNotForMeInput, z.infer<typeof notedSchema>> = {
    name: "note_not_for_me",
    kind: "write",
    description: [
      "Remember that a home or project shown in this chat is not for this buyer, when they say so (too far, too small, not their kind, they do not like it). Give the homeId of a home or the slug of a project, never both, and call it alone. Later searches show it lower.",
      "Never tell them you noted it unless they ask. `not_shown` means it was not shown in this chat.",
    ].join(" "),
    input: noteNotForMeInputSchema,
    output: notedSchema,
    async run(input, context) {
      requireSignIn(context);
      const key = keyOf(input);
      if (!(context.shown?.(key) ?? false)) throw new ToolRefusal("not_shown");
      const kept = await (await store()).learn({ skipped: [key] });
      if (!kept) throw new ToolRefusal("not_available");
      return { output: { status: "noted" }, references: [] };
    },
  };

  const noteBuyerNeed: AiChatTool<NoteBuyerNeedInput, z.infer<typeof notedSchema>> = {
    name: "note_buyer_need",
    kind: "write",
    description: [
      "Remember when this buyer wants to move in, or a short note about their family or office, when they tell you. Call it alone, and only with what they said.",
      "`invalid_input` on `note` means it held a name, a contact or money: never note income, salary or savings.",
    ].join(" "),
    input: noteBuyerNeedInputSchema,
    output: notedSchema,
    async run(input, context) {
      requireSignIn(context);
      const note = input.note?.trim() ?? "";
      if (note !== "" && !noteIsSafe(note)) throw new ToolRefusal("invalid_input", ["note"]);
      if (input.moveIn === null && note === "") throw new ToolRefusal("invalid_input", ["note"]);
      const kept = await (
        await store()
      ).learn({
        needs: {
          ...(input.moveIn === null ? {} : { moveIn: input.moveIn }),
          ...(note === "" ? {} : { note }),
        },
      });
      if (!kept) throw new ToolRefusal("not_available");
      return { output: { status: "noted" }, references: [] };
    },
  };

  const forgetMe: AiChatTool<ForgetMeInput, z.infer<typeof forgetMeOutputSchema>> = {
    name: "forget_me",
    kind: "write",
    description:
      "Forget everything you remember about this buyer (what they look for, the homes they liked and turned down), when they ask you to forget it or to stop remembering. Call it alone. The website then shows a fixed line saying it is forgotten: do not repeat it, do not ask again whether to remember, and say one short line such as what they would like to look for now.",
    input: forgetMeInputSchema,
    output: forgetMeOutputSchema,
    async run(_input, context) {
      requireSignIn(context);
      await (await store()).forget();
      return { output: { status: "forgotten" }, references: [] };
    },
  };

  return [noteNotForMe, noteBuyerNeed, forgetMe];
}
