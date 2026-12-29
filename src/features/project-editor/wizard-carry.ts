import type { ProjectFieldName, ProjectFieldValues } from "@/components/domain/project-fields";
import type { DraftStep } from "./draft-steps";
import type { ProjectErrorField } from "./form";

/**
 * What a new project's wizard hands to the wizard of its new draft (ADR-256). A new project is held in the browser
 * through steps 1 and 2; when the draft is made the page moves to the draft's own address, and a new wizard mounts from
 * what the server stored. Most of what the first wizard knew is stored by then (it saves the later steps' answers
 * itself), so the second needs only what the server cannot hold: which answers the AI filled and the person has not
 * checked, and any step the server refused, with its boxes as they were typed and the words for what it said.
 *
 * The notes live in this module's memory, keyed by the draft's id: the move is a client-side navigation, so the same
 * module serves both wizards. Nothing is written to storage, a cookie or the address, and a note is used once. A full
 * page load simply finds none, and the page shows what is stored.
 */
export type WizardCarry = {
  /** The boxes the AI filled that the person has not checked yet ("Check this"). */
  checkThis: ProjectFieldName[];
  /** The steps the server refused: they are saved again on Continue, Back, Save and exit and Send. */
  unsaved: DraftStep[];
  /** The boxes of those steps as they were typed (the draft holds none of them). */
  values: Partial<ProjectFieldValues>;
  /** What the server said about boxes, in words, to show on the boxes. */
  errors: Partial<Record<ProjectErrorField, string>>;
  /** What the server said about the extra boxes the super admin added, in words, by box id. */
  extraErrors: Record<string, string>;
};

const held = new Map<string, WizardCarry>();

/** Keeps the notes for the draft that is about to open. */
export function holdCarry(projectId: string, carry: WizardCarry): void {
  held.set(projectId, carry);
}

/** The notes for a draft, or undefined. Reading changes nothing, so a render that runs twice sees the same. */
export function peekCarry(projectId: string): WizardCarry | undefined {
  return held.get(projectId);
}

/** Forgets the notes once the draft's wizard has them (it calls this after it first shows). */
export function dropCarry(projectId: string): void {
  held.delete(projectId);
}
