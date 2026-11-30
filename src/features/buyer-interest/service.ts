import "server-only";
import { ActionError } from "@/server/actions/normalise-error";
import type { InterestItem } from "@/server/audit/buyer-interest";
import type { InterestNotice, NoticeAnswerInput, RecordInterestInput } from "./schemas";

/**
 * The one item a website action records (ADR-226). The database looks the home or project up, refuses one nobody can
 * see, and keeps "once a day" for a page and a comparison; with the setting off nothing is sent at all.
 */
export function siteInterestItem(input: RecordInterestInput): InterestItem {
  return { kind: input.kind, key: input.key, action: input.action, source: "site" };
}

export interface RecordInterestDeps {
  readonly enabled: boolean;
  write(userId: string, items: readonly InterestItem[], requestId: string): Promise<void>;
}

/** Records the item for the signed-in customer; with the setting off it does nothing and says so. */
export async function recordSiteInterest(
  deps: RecordInterestDeps,
  userId: string,
  input: RecordInterestInput,
  requestId: string,
): Promise<{ recorded: boolean }> {
  if (!deps.enabled) return { recorded: false };
  await deps.write(userId, [siteInterestItem(input)], requestId);
  return { recorded: true };
}

/** What the notice and the setting need from the database, as the signed-in customer. */
export interface NoticeStore {
  /** The notice to show now (the database records that it was shown), or null. */
  next(skip: readonly string[]): Promise<InterestNotice | null>;
  /** Keeps the answer; a home with no notice shown in the last day is "not found". */
  answer(input: NoticeAnswerInput): Promise<void>;
  /** Turns the customer's own setting on or off and answers the new value. */
  setContact(on: boolean): Promise<boolean>;
}

/** A remembered home or project of the chat (`home:<id>`, `project:<slug>`), the only shape passed on. */
const RECORD_KEY = /^(home|project):[a-z0-9-]{1,160}$/;
const SKIP_MAX = 100;

/** The homes the chat offered in this conversation, cleaned to what the database accepts. */
export function skipKeys(offered: readonly string[]): string[] {
  return [...new Set(offered.filter((key) => RECORD_KEY.test(key)))].slice(0, SKIP_MAX);
}

/** The notice to show, or null; with the setting off there is never one and the database is not asked. */
export async function nextNotice(
  enabled: boolean,
  store: NoticeStore,
  offered: readonly string[],
): Promise<InterestNotice | null> {
  if (!enabled) return null;
  return store.next(skipKeys(offered));
}

/** Keeps the customer's answer. With the setting off the notice does not exist. */
export async function answerNotice(
  enabled: boolean,
  store: NoticeStore,
  input: NoticeAnswerInput,
): Promise<{ answered: true }> {
  if (!enabled) throw new ActionError("NOT_FOUND", "Buyer interest is switched off");
  await store.answer(input);
  return { answered: true };
}

/** Turns "Let builders and agents contact me" on or off. With the setting off the switch does not exist. */
export async function setBuilderContact(
  enabled: boolean,
  store: NoticeStore,
  on: boolean,
): Promise<{ on: boolean }> {
  if (!enabled) throw new ActionError("NOT_FOUND", "Buyer interest is switched off");
  return { on: await store.setContact(on) };
}
