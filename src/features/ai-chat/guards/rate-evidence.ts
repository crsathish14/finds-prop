/**
 * The fact check of a charge rate (ADR-248): a percentage the total-cost sum of `calculate_emi` uses, such as stamp duty
 * or registration, must be one that a lookup of this customer message gave: a trusted website (`search_web`), or an
 * article or a question of the site's Blog and FAQ (`search_content`, `get_content_item`). A rate from the model's
 * memory is never worked into a sum, so a total is never built on a figure nobody can point to.
 *
 * A figure counts only where the text writes it as a percentage ("7%", "7 per cent", "7 percent"), so a year or a price
 * in the same text never backs a rate. Pure functions; nothing is stored or logged.
 */
import type { EarlierOutput } from "../tools/types";
import { withAsciiDigits } from "./number-grounding";

/** The lookups whose results may back a rate: the web search, and the site's articles and questions. */
export const RATE_EVIDENCE_TOOLS: readonly string[] = [
  "search_web",
  "search_content",
  "get_content_item",
];

/** A number, then a percent sign or the words per cent or percent. */
const PERCENTAGE = /(?<![\p{L}\p{N}.,])(\d+(?:\.\d+)?)\s*(?:%|per\s?cent(?![a-z]))/gu;

/** The key a rate is compared by: two decimals at most, so 7, 7.0 and 7.00 are the same. */
export function rateKey(percent: number): string {
  return (Math.round(percent * 100) / 100).toString();
}

/** Every rate a text writes as a percentage, as comparison keys. */
export function percentageFigures(text: string): Set<string> {
  const prepared = withAsciiDigits(text.normalize("NFKC")).toLowerCase();
  const figures = new Set<string>();
  for (const match of prepared.matchAll(PERCENTAGE)) {
    figures.add(rateKey(Number.parseFloat(match[1] ?? "0")));
  }
  return figures;
}

/** The rates that the lookups of this message back, from the results of the evidence tools only. */
export function backedRates(earlier: readonly EarlierOutput[]): Set<string> {
  const rates = new Set<string>();
  for (const result of earlier) {
    if (!RATE_EVIDENCE_TOOLS.includes(result.tool)) continue;
    for (const figure of percentageFigures(result.content)) rates.add(figure);
  }
  return rates;
}
