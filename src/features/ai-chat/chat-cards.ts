import "server-only";
import { createTranslator } from "next-intl";
import type { ProjectCardData } from "@/components/domain/project-card";
import type { PropertyCardData } from "@/components/domain/property-card";
import { getProject, toProjectCard } from "@/features/projects";
import { getProperty } from "@/features/property";
import { toSavedCard } from "@/features/saved";
import messages from "@/i18n/messages/en.json";
import type { Translate } from "@/lib/format";
import { PROJECT_PRIME_DEFAULTS } from "@/lib/project-prime";
import { publicEnv } from "@/lib/public-env";
import { carriesFeatured, projectTier } from "./ranking/promotions";
import { getPrimeRules, getPromotionLists } from "./ranking/reads.server";
import type { ChatCardReference } from "./schemas";

/** One card the chat draws under an answer: the card's facts, and what the Compare control needs. */
export type ChatCardView =
  | {
      readonly kind: "home";
      readonly key: string;
      readonly shortId: string;
      readonly card: PropertyCardData;
    }
  | {
      readonly kind: "project";
      readonly key: string;
      /** The project's slug, for the heart (ADR-227). */
      readonly slug: string;
      readonly card: ProjectCardData;
    };

/**
 * The words on a card come from the English catalogue directly, as the chat endpoint does for its fixed replies. This
 * runs inside a Server Action, where `getTranslate()` cannot be used: it reads the locale through next/root-params,
 * which only works in the context of a route (every card read failed on dev for that reason, 16 Nov 2026). Nothing
 * from the browser chooses the language, so there is no input to validate.
 */
const translate = createTranslator({ locale: "en", messages }) as unknown as Translate;

/**
 * The cards for the references an answer named, in the same order. A card is built from the public pages' own
 * cached reads (as a visitor, approved and visible items only), so a card cannot show more than its page does. A
 * home or project that is not there any more is left out, never an error. A read that fails throws, and the chat
 * shows the answer without its cards. The model never writes a link: the card's address is built here from the id
 * or the slug the database returned.
 */
export async function readChatCards(
  references: readonly ChatCardReference[],
): Promise<ChatCardView[]> {
  const supabaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL;
  // Read once for every card of the answer, and only when one of them is a project (ADR-208).
  const anyProject = references.some((reference) => reference.kind === "project");
  const [primeRules, promotions] = anyProject
    ? await Promise.all([getPrimeRules(), getPromotionLists()])
    : [null, null];
  const cards = await Promise.all(
    references.map(async (reference): Promise<ChatCardView | null> => {
      if (reference.kind === "home") {
        const result = await getProperty(reference.homeId);
        if (result.status !== "found") return null;
        const card = toSavedCard(result.property, { translate, supabaseUrl });
        return {
          kind: "home",
          key: `home:${result.property.shortId}`,
          shortId: result.property.shortId,
          // A featured home keeps its Featured badge in the chat (ADR-215, changing ADR-206).
          card,
        };
      }
      const result = await getProject(reference.slug);
      if (result.status !== "found") return null;
      const project = result.project;
      return {
        kind: "project",
        key: `project:${project.slug}`,
        slug: project.slug,
        card: toProjectCard(
          {
            slug: project.slug,
            name: project.name,
            developerName: project.developer.name,
            status: project.status,
            offerType: project.offerType,
            price: project.price,
            priceType: project.priceType,
            bhkOptions: project.bhkOptions,
            locality: project.locality,
            coverPath: project.images[0] ?? null,
            // A promoted project (a paying builder's, or featured in moderation) carries Featured in the chat
            // (ADR-215, changing ADR-206). The tier is the ranking's own, from the admin's lists.
            featured:
              promotions !== null &&
              carriesFeatured(
                projectTier(
                  {
                    slug: project.slug,
                    builderId: project.developer.id,
                    featured: project.featured,
                  },
                  promotions,
                ),
              ),
          },
          supabaseUrl,
          // Prime is a fact about the project, not a promotion, so the chat shows its badge (ADR-208).
          primeRules ?? PROJECT_PRIME_DEFAULTS,
        ),
      };
    }),
  );
  return cards.filter((card): card is ChatCardView => card !== null);
}
