import "server-only";
import { createTranslator } from "next-intl";
import { after } from "next/server";
import {
  AI_MESSAGE_HARD_STOP_MS,
  AI_MESSAGE_TIME_LIMIT_MS,
  AI_SUGGESTED_REPLIES_ON,
  capacityMode,
} from "@/config/ai";
import { getListedCities, getSelectedCity } from "@/features/cities";
import { getFeatureFlags } from "@/features/site";
import messages from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import { chooseAiProvider, chooseWebSearch, type AiProvider } from "@/server/ai";
import { writeAiUsage } from "@/server/audit/ai-usage";
import { writeBuyerInterest } from "@/server/audit/buyer-interest";
import { SERVER_WEB_ANSWER_STORE } from "@/server/audit/web-answers";
import { getSessionView } from "@/server/auth/get-session-view";
import { env } from "@/server/env";
import { logger } from "@/server/logger";
import { reportError } from "@/server/observability";
import { enforceAiChatRateLimits, requestVisitorHash } from "@/server/rate-limit/rate-limit";
import { realContextReads } from "../context/reads";
import { suggestReplies } from "./suggestions";
import { buildConfirmCard, realConfirmCardDeps } from "../confirm/build-card";
import { getHomePoint, getProjectPoint } from "../listing-points";
import { createRealPlaceLookup, lookUpNearby } from "../real-place-lookup";
import { chatInterestItems } from "../interest-points";
import { createAiChatTools } from "../tools/registry";
import { createSearchWebTool } from "../tools/search-web";
import { REAL_LEARN_READS } from "../buyer-memory/reads";
import { buyerMemoryStore } from "../buyer-memory/store";
import { matchEmailsChatStore } from "../match-emails/store";
import { matchEmailsEnabled } from "../match-emails/switches";
import { createBuyerMemoryTools } from "../buyer-memory/tools";
import type { AgentDone } from "../agent-types";
import type { ChatDeps, ChatUsageRecord } from "./types";

/**
 * The usage step (ADR-128 section 8, decision D8 option A): one row in `ai_usage_events` per message, written through
 * the service role by `server/audit/ai-usage.ts`. The row is names and numbers only, never message text. The model and
 * provider come from the configuration. A failed write throws; the handler catches it, so it never changes the answer.
 */
async function writeUsage(record: ChatUsageRecord): Promise<void> {
  await writeAiUsage({ ...record, provider: env.AI_PROVIDER ?? null, model: env.AI_MODEL ?? null });
}

/** `after` throws outside a request (and a platform may not support it); the work then simply runs unwatched. */
function keepAlive(work: Promise<unknown>): void {
  try {
    after(work);
  } catch (error) {
    logger.warn("ai chat could not hand work to after", { error });
  }
}

/** The words of the fixed replies, from the English catalogue: the assistant's wording is not chosen per page or locale. */
const translate = createTranslator({ locale: "en", messages }) as unknown as Translate;

/**
 * The real dependencies of the endpoint. With `FLAG_AI_PLACE_SEARCH` on (and the chat itself on) the search tool takes a
 * place and the system prompt carries the rules for places (ADR-142); with it off nothing about a place reaches the
 * model, and the tool is the one that always existed. With the OpenAI provider the web search is added on a message
 * whose customer is signed in while the server setting `FLAG_AI_WEB_SEARCH` is on (ADR-218). Made for one request, so the place lookup's memory is one message long.
 */
export function createChatDeps(): ChatDeps {
  const placeSearch = env.FLAG_AI_SEARCH && env.FLAG_AI_PLACE_SEARCH;
  // "What is near this home or project" (ADR-222): only with FLAG_AI_NEARBY_PLACES on.
  const nearbyPlaces = env.FLAG_AI_SEARCH && env.FLAG_AI_NEARBY_PLACES;
  // The web search (ADR-218): only with FLAG_AI_WEB_SEARCH on and the OpenAI provider; no database read per message.
  const searcher = env.FLAG_AI_WEB_SEARCH ? chooseWebSearch(env.AI_PROVIDER ?? "") : null;
  return {
    isEnabled: () => getFeatureFlags().aiSearch,
    getSession: getSessionView,
    enforceLimits: enforceAiChatRateLimits,
    createProvider: () => chooseAiProvider(env.AI_PROVIDER ?? ""),
    tools: createAiChatTools(
      placeSearch ? createRealPlaceLookup() : undefined,
      nearbyPlaces
        ? { homePoint: getHomePoint, projectPoint: getProjectPoint, lookup: lookUpNearby }
        : undefined,
    ),
    ...(placeSearch ? { placeSearch } : {}),
    ...(searcher === null
      ? {}
      : {
          webSearch: { tool: createSearchWebTool({ searcher, store: SERVER_WEB_ANSWER_STORE }) },
        }),
    chosenCity: async () => {
      const [chosen, listed] = await Promise.all([getSelectedCity(), getListedCities()]);
      return {
        name: chosen.name,
        others: listed.filter((city) => city.key !== chosen.key).map((city) => city.name),
      };
    },
    translate,
    confirmCard: (offer, session) =>
      buildConfirmCard(offer, session, realConfirmCardDeps(translate)),
    contextReads: realContextReads,
    ...(AI_SUGGESTED_REPLIES_ON
      ? {
          suggestReplies: (
            provider: AiProvider,
            asked: {
              customerMessage: string;
              answer: string;
              listed: string | null;
              signal: AbortSignal;
              most: number;
            },
          ) => suggestReplies({ provider, ...asked }),
        }
      : {}),
    capacity: capacityMode(env.AI_MODEL_CAPACITY),
    recordUsage: writeUsage,
    // Buyer interest points (ADR-226): only with FLAG_BUYER_INTEREST on. The tools and the prompt above do not read the
    // flag, so the model gets the same prompt and tool list either way (UT-buyer-interest-chat-unchanged).
    ...(env.FLAG_BUYER_INTEREST
      ? {
          recordInterest: (
            userId: string,
            agent: AgentDone,
            requestId: string,
            aboutBefore: string | null,
          ) => writeBuyerInterest(userId, chatInterestItems(agent, aboutBefore), requestId),
        }
      : {}),
    // The buyer memory (ADR-249): only with FLAG_AI_BUYER_MEMORY on. Off, the prompt and tools are exactly as before.
    ...(env.FLAG_AI_BUYER_MEMORY
      ? {
          buyerMemory: {
            store: buyerMemoryStore,
            tools: createBuyerMemoryTools(buyerMemoryStore),
            reads: REAL_LEARN_READS,
          },
        }
      : {}),
    // The daily match emails (ADR-250): only with FLAG_AI_MATCH_EMAILS, FLAG_AI_BUYER_MEMORY and FLAG_CUSTOMER_EMAIL on.
    ...(matchEmailsEnabled() ? { matchEmails: { store: matchEmailsChatStore } } : {}),
    visitorHash: requestVisitorHash,
    keepAlive,
    reportError,
    timing: { timeLimitMs: AI_MESSAGE_TIME_LIMIT_MS, hardStopMs: AI_MESSAGE_HARD_STOP_MS },
  };
}
