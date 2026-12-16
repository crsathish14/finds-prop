import Link from "next/link";
import { Container } from "@/components/layout/container";
import { EmptyState } from "@/components/patterns/empty-state";
import { Button } from "@/components/ui/button";
import { getTranslate } from "@/features/site";

/**
 * Where the stop link of a match email lands (ADR-250): the shared empty-state pattern saying the emails stopped, or that
 * the link did not work, with one way back to the assistant. Nothing is read here: the route handler did the stopping
 * and chose the page. The words are in `en.json`, approved by the owner on 14 Dec 2026.
 */
const WORDS = {
  stopped: {
    metaTitle: "ai.matchEmails.stopped.metaTitle",
    title: "ai.matchEmails.stopped.title",
    body: "ai.matchEmails.stopped.body",
    action: "ai.matchEmails.stopped.action",
  },
  notStopped: {
    metaTitle: "ai.matchEmails.notStopped.metaTitle",
    title: "ai.matchEmails.notStopped.title",
    body: "ai.matchEmails.notStopped.body",
    action: "ai.matchEmails.notStopped.action",
  },
} as const;

export type MatchEmailsStopKind = keyof typeof WORDS;

/** The page title of each outcome. */
export async function matchEmailsStopTitle(kind: MatchEmailsStopKind): Promise<string> {
  const translate = await getTranslate();
  return translate(WORDS[kind].metaTitle);
}

export async function MatchEmailsStopScreen({ kind }: { kind: MatchEmailsStopKind }) {
  const translate = await getTranslate();
  const words = WORDS[kind];
  return (
    <Container size="narrow" className="py-10">
      <EmptyState as="h1" title={translate(words.title)} description={translate(words.body)}>
        <Button asChild>
          <Link href="/ai-search">{translate(words.action)}</Link>
        </Button>
      </EmptyState>
    </Container>
  );
}
