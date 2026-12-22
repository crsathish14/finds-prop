import type { Metadata } from "next";
import {
  AiProblemsBoard,
  deleteAiProblem,
  getAiProblems,
  problemFilterSchema,
  reviewAiProblem,
} from "@/features/builder-ai-admin";
import { getTranslate } from "@/features/site";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.aiProblems.metaTitle") };
}

/**
 * The admin's "AI problems" page (ADR-259): the chats builders reported with "Report a problem", newest first, with
 * the conversation as it was saved (contact details already hidden), a note and a Resolved button. The address names the
 * filter (`?state=all`). Read as the signed-in admin; the database function returns nothing to anyone else, and the role
 * gate in the layout has already sent anyone else away.
 */
export default async function AiProblemsPage({ searchParams }: PageProps) {
  const filters = problemFilterSchema.parse(await searchParams);
  const reports = await getAiProblems(filters);
  return (
    <AiProblemsBoard
      reports={reports}
      state={filters.state}
      actions={{ review: reviewAiProblem, remove: deleteAiProblem }}
    />
  );
}
