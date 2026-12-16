import type { Metadata } from "next";
import { matchEmailsStopTitle, MatchEmailsStopScreen } from "@/features/ai-chat";
import { NO_INDEX } from "@/features/seo";

export async function generateMetadata(): Promise<Metadata> {
  return { title: await matchEmailsStopTitle("stopped"), ...NO_INDEX };
}

/**
 * Where the stop link of a match email sends the browser (ADR-250) when the emails were stopped. Kept out of
 * search engines. The page only composes.
 */
export default function Page() {
  return (
    <main id="main" className="flex-1">
      <MatchEmailsStopScreen kind="stopped" />
    </main>
  );
}
