import type { Translate } from "@/lib/format";

/**
 * The offer of daily emails of new matches, and its two buttons (ADR-250, AI first-time buyer plan step 5b). It is made
 * the way the memory question is (ADR-249): the server sends a fixed notice line and fixed reply buttons, the parts
 * every other fixed line and button uses, and a press sends `emails: "yes"` or `"no"` with the message, so the server
 * records the answer from the press itself and never from what the model reads.
 *
 * The owner approved the words on 14 Dec 2026, and asked for the line about adding an email to show once ever.
 */

/** The `en.json` keys, written out as literals so the message check finds each one in use. */
export const MATCH_EMAIL_MESSAGE_KEYS = {
  ask: "ai.matchEmails.ask",
  noEmail: "ai.matchEmails.noEmail",
  emailMatchesYes: "ai.replies.emailMatchesYes",
  emailMatchesNo: "ai.replies.emailMatchesNo",
} as const;

export type EmailsAnswer = "yes" | "no";

/** The answer a button press carries, or undefined for any other button. */
export function emailsAnswerOf(replyKey: string): EmailsAnswer | undefined {
  if (replyKey === "emailMatchesYes") return "yes";
  if (replyKey === "emailMatchesNo") return "no";
  return undefined;
}

/** What the request carries: only "yes" or "no" is an answer; anything else is none. */
export function readEmailsAnswer(value: unknown): EmailsAnswer | null {
  return value === "yes" || value === "no" ? value : null;
}

/** The two buttons under the offer. */
export function emailsReplies(translate: Translate): { key: string; text: string }[] {
  return [
    { key: "emailMatchesYes", text: translate(MATCH_EMAIL_MESSAGE_KEYS.emailMatchesYes) },
    { key: "emailMatchesNo", text: translate(MATCH_EMAIL_MESSAGE_KEYS.emailMatchesNo) },
  ];
}

/**
 * What the database did with a press (`buyer_match_emails_answer`): turned on, turned off, nothing because the account
 * has no verified email, or nothing because the buyer is not remembered.
 */
export const EMAILS_ANSWER_RESULTS = ["on", "off", "no_email", "not_remembered"] as const;
export type EmailsAnswerResult = (typeof EMAILS_ANSWER_RESULTS)[number];

export function readEmailsAnswerResult(value: unknown): EmailsAnswerResult | null {
  return EMAILS_ANSWER_RESULTS.find((result) => result === value) ?? null;
}

/** After "No, thanks" the offer waits this long, as the memory question does (ADR-249). */
export const MATCH_EMAILS_ASK_AGAIN_DAYS = 90;
const DAY_MS = 86_400_000;

/** Where the buyer stands on the emails, from their memory row. */
export interface EmailsStanding {
  /** They agreed to be remembered (ADR-249). */
  readonly remembered: boolean;
  readonly on: boolean;
  /** The day they last said no, or null. */
  readonly declinedAt: string | null;
  /** The line about adding an email was shown to them before, in any chat: it never shows again. */
  readonly noEmailShown: boolean;
}

/**
 * Whether the offer may be made on this message: a remembered buyer whose emails are off, who did not say no in the
 * last 90 days, and who did not just press one of the two buttons.
 */
export function mayOfferEmails(
  standing: EmailsStanding | null,
  pressed: EmailsAnswer | null,
  now: Date = new Date(),
): boolean {
  if (standing === null || !standing.remembered || standing.on || pressed !== null) return false;
  if (standing.declinedAt === null) return true;
  const declined = Date.parse(standing.declinedAt);
  return Number.isNaN(declined) || now.getTime() - declined >= MATCH_EMAILS_ASK_AGAIN_DAYS * DAY_MS;
}

/** What the turn shows after a search answer: the offer with its buttons, the line about adding an email, or nothing. */
export type EmailsOffer = "ask" | "no_email";
