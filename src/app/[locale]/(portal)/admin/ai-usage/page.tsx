import type { Metadata } from "next";
import { estimateSpendUsd } from "@/features/ai-assistant";
import {
  AiUsageBoard,
  getAiUsage,
  setBuilderAiBlock,
  usageFilterSchema,
} from "@/features/builder-ai-admin";
import { getTranslate } from "@/features/site";

type PageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

// The portal layout already says the page is never indexed.
export async function generateMetadata(): Promise<Metadata> {
  const translate = await getTranslate();
  return { title: translate("admin.aiUsage.metaTitle") };
}

/**
 * The admin's "AI usage" page (ADR-259): who used the builder AI in the last day, week or month, with the calls, the
 * busiest hour, the estimated cost (worked out from the tokens with the same price table as the AI assistant page,
 * never a bill) and why calls stopped. Numbers only: the usage table holds no message text.
 */
export default async function AiUsagePage({ searchParams }: PageProps) {
  const filters = usageFilterSchema.parse(await searchParams);
  const usage = await getAiUsage(filters);
  const rows = usage.map((row) => ({
    ...row,
    costUsd: estimateSpendUsd({
      messages: row.calls,
      inputTokens: row.inputTokens,
      cachedInputTokens: row.cachedInputTokens,
      outputTokens: row.outputTokens,
      webSearches: 0,
    }),
  }));
  return <AiUsageBoard rows={rows} hours={filters.hours} actions={{ block: setBuilderAiBlock }} />;
}
