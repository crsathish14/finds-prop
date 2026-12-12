import { Skeleton } from "@/components/ui/skeleton";
import { CompareCardToggle, CompareChatBar } from "@/features/compare";
import { SaveHomeButton, SaveProjectButton, SavedSync } from "@/features/saved";
import { getSiteSettings } from "@/features/site";
import { getSessionView } from "@/server/auth/get-session-view";
import { logger } from "@/server/logger";
import { readContextStrip } from "./chat-cards";
import { realContextReads } from "./context/reads";
import { readContextParams } from "./context/page-context";
import { resolveContext } from "./context/resolve";
import { ChatIsland } from "./chat/chat.client";
import { chatOwnerTag } from "./state/chat-owner";

export type AiChatScreenProps = {
  /** The address's search parameters (`?home=`, `?project=`, `?compare=`), read under the page's Suspense. */
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The body of `/ai-search`: who is signed in, and the chat island. Who is signed in is read here on the server (from
 * the verified token) and passed as an opaque owner tag (AI-BUG-003: `GUEST_OWNER`, or an HMAC of the account, never
 * its id), so the island can tell a visitor who has come back from signing in, and drop a chat kept for someone else.
 * It reads cookies, so the page puts it under Suspense. The island never decides who may chat: the endpoint does.
 * It also hands the island the heart and Compare controls of the answer cards, because the island may not import the
 * features that own them (their indexes hold server code). The disclaimer the super admin wrote for this page
 * (ADR-152) is read here from the cached site content and handed to the island, which draws it under the example
 * questions until the visitor starts chatting.
 */
export async function AiChatScreen({ searchParams }: AiChatScreenProps) {
  const [session, params, settings] = await Promise.all([
    getSessionView(),
    searchParams,
    getSiteSettings(),
  ]);
  // The page the chat was opened from (AI-P7-T01): checked here against what is listed now, so a bad or stale link
  // simply opens the chat with no context. A read that fails does the same. Only ids go on to the island. A guest is
  // given no project, by the endpoint's own rule (login wall, ADR-171), so the page never shows a project the
  // assistant would ignore.
  const context = await resolveContext(readContextParams(params), realContextReads, {
    projects: session !== null,
  }).catch(() => null);
  // The "Asking about" strip above the box: the public card's facts for that context. A failed read means no strip.
  const strip = await readContextStrip(context).catch((error: unknown) => {
    logger.error("ai chat context strip could not be read", { error });
    return null;
  });
  return (
    <ChatIsland
      owner={chatOwnerTag(session?.userId ?? null)}
      context={context}
      strip={strip}
      disclaimer={settings.disclaimers.aiSearch ?? ""}
      controls={{
        Save: SaveHomeButton,
        SaveProject: SaveProjectButton,
        SavedSync,
        Compare: CompareCardToggle,
        CompareBar: CompareChatBar,
      }}
    />
  );
}

/** What shows while the session is read. */
export function AiChatScreenSkeleton() {
  return (
    <div aria-busy="true" className="mx-auto grid w-full max-w-205 gap-6 px-gutter py-10">
      <Skeleton shape="title" className="w-2/3" />
      <Skeleton shape="text" className="w-full" />
      <Skeleton className="h-32 w-full" />
    </div>
  );
}
