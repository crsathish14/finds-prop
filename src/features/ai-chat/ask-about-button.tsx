import { unstable_rethrow } from "next/navigation";
import { AiCta } from "@/components/ui/ai-cta.client";
import { AiSparkle } from "@/components/ui/ai-sparkle";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { InlinePhoneSignIn } from "@/features/auth";
import { getFeatureFlags, getTranslate } from "@/features/site";
import { publicEnv } from "@/lib/public-env";
import { getSessionView } from "@/server/auth/get-session-view";
import { logger } from "@/server/logger";
import { AskProjectGate } from "./ask-project-gate.client";
import { chatContextHref, type ContextSubject } from "./context/page-context";

const LABEL_KEYS = {
  home: "ai.askHome",
  project: "ai.askProject",
  compare: "ai.askCompare",
} as const;

/**
 * "Ask about this home", "Ask about this project" and "Ask about these homes" (AI-P7-T01, owner decision of 16 Nov
 * 2026): a secondary button that is a link to the chat with the item as its context. The link carries the public id
 * or ids and nothing else; the chat checks them on the server. While `FLAG_AI_SEARCH` is off it is not drawn at all,
 * so nothing on the page points to a chat that does not exist (R-FE-17). It needs no sign-in; the project page uses
 * `AskProjectButton` below instead, because the chat gives a guest no project.
 * It gets the AI motion (AiCta "outline"): a short wiggle the first time it scrolls into view, then a calmer idle loop.
 */
export async function AskAboutButton({ subject }: { subject: ContextSubject }) {
  if (!getFeatureFlags().aiSearch) return null;
  const translate = await getTranslate();
  return (
    <Button asChild variant="secondary" size="sm">
      <AiCta name="ask" variant="outline" entrance>
        <Link href={chatContextHref(subject)} className="no-underline hover:no-underline">
          <AiSparkle />
          {translate(LABEL_KEYS[subject.kind])}
        </Link>
      </AiCta>
    </Button>
  );
}

/** Whether someone is signed in, by the chat's own rule. A failed read asks for sign-in: the safe answer. */
async function isSignedIn(): Promise<boolean> {
  try {
    return (await getSessionView()) !== null;
  } catch (error) {
    // Next.js uses thrown signals for prerendering and redirects; they are not failures to read.
    unstable_rethrow(error);
    logger.error("ask about this project could not read the session", { error });
    return false;
  }
}

/**
 * "Ask about this project" on the project page. The chat gives a guest no project (login wall, ADR-171), so a guest's
 * press opens the phone sign-in first and goes to the chat once signed in. It reads who is looking, so the page puts
 * it under Suspense with `AskProjectFallback`.
 */
export async function AskProjectButton({ slug }: { slug: string }) {
  if (!getFeatureFlags().aiSearch) return null;
  return projectGate(slug, await isSignedIn());
}

/** What stands in while the check of who is looking runs: the guest's button, so nothing moves when it arrives. */
export async function AskProjectFallback({ slug }: { slug: string }) {
  if (!getFeatureFlags().aiSearch) return null;
  return projectGate(slug, false);
}

async function projectGate(slug: string, signedIn: boolean) {
  const translate = await getTranslate();
  return (
    <AskProjectGate
      href={chatContextHref({ kind: "project", slug })}
      signedIn={signedIn}
      label={translate(LABEL_KEYS.project)}
    >
      <InlinePhoneSignIn siteKey={publicEnv.NEXT_PUBLIC_TURNSTILE_SITE_KEY} />
    </AskProjectGate>
  );
}
