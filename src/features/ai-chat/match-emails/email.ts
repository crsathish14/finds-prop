import type { Translate } from "@/lib/format";
import type { MailMessage } from "@/server/mail";
import type { MatchCandidate } from "./matching";

/**
 * The match email (ADR-250): plain text, like every mail the site sends (ADR-181), in the words of `en.json`
 * (`ai.matchEmails.email.*`, drafts until the owner approves them). Each home or project is one line of its title, its
 * place and its price, then its link; the email ends with the assistant's link, why it was sent and the one-click stop
 * link, which also goes in the unsubscribe header. It holds no need, no name and no message text.
 */

export const MATCH_EMAIL_KEYS = {
  subject: "ai.matchEmails.email.subject",
  greeting: "ai.matchEmails.email.greeting",
  intro: "ai.matchEmails.email.intro",
  assistant: "ai.matchEmails.email.assistant",
  why: "ai.matchEmails.email.why",
  stop: "ai.matchEmails.email.stop",
  signOff: "ai.matchEmails.email.signOff",
} as const;

/** The site's address with no trailing slash, and the path of a page on it. */
export function siteLink(siteUrl: string, path: string): string {
  return `${siteUrl.replace(/\/+$/u, "")}${path}`;
}

/** The stop link of one email. */
export function stopLink(siteUrl: string, token: string): string {
  return siteLink(siteUrl, `/api/match-emails/stop?token=${encodeURIComponent(token)}`);
}

export function matchEmail(input: {
  readonly to: string;
  readonly matches: readonly MatchCandidate[];
  readonly siteUrl: string;
  readonly stopUrl: string;
  readonly translate: Translate;
}): MailMessage {
  const { translate, matches, siteUrl } = input;
  const count = matches.length;
  const items = matches.map((match) => {
    const line = [match.title, match.place, match.priceText]
      .filter((part): part is string => part !== null && part !== "")
      .join(" · ");
    return `- ${line}\n  ${siteLink(siteUrl, match.path)}`;
  });
  const text = [
    translate(MATCH_EMAIL_KEYS.greeting),
    "",
    translate(MATCH_EMAIL_KEYS.intro, { count }),
    "",
    items.join("\n\n"),
    "",
    translate(MATCH_EMAIL_KEYS.assistant, { link: siteLink(siteUrl, "/ai-search") }),
    "",
    translate(MATCH_EMAIL_KEYS.signOff),
    "",
    "--",
    translate(MATCH_EMAIL_KEYS.why),
    translate(MATCH_EMAIL_KEYS.stop, { link: input.stopUrl }),
  ].join("\n");
  return {
    to: input.to,
    subject: translate(MATCH_EMAIL_KEYS.subject, { count }),
    text,
    unsubscribeUrl: input.stopUrl,
  };
}
