import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { agentPath, getAgent } from "@/features/agents";
import {
  builderPath,
  BuilderListings,
  BuilderProfile,
  getBuilder,
  isBuilderId,
  revealBuilderContact,
  RevealBuilderContact,
} from "@/features/builder-page";
import { exploreHref } from "@/features/explore";
import { pageMetadata } from "@/features/seo";
import { getFeatureFlags, getTranslate, SearchLinks } from "@/features/site";
import { publicEnv } from "@/lib/public-env";

type PageProps = { params: Promise<{ id: string }> };

/** Where "Browse projects" leads: the projects list (the same address as New launches' "See all projects"). */
const PROJECTS_PATH = "/projects";

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const translate = await getTranslate();
  const builder = isBuilderId(id) ? await getBuilder(id.toLowerCase()) : null;
  if (!builder) return { title: translate("builderPage.notFound.title") };
  return pageMetadata({
    title: builder.name,
    description: translate("builderPage.metaFallback", { name: builder.name }),
    path: builderPath(builder.id),
    siteName: translate("meta.title"),
  });
}

/**
 * A builder's own page (owner request, 3 Dec 2026, the twin of the agent's page, ADR-231). The address is the builder's
 * id; an id that is no active builder (an agent, a builder switched off, anything else) is "not found". The page holds no
 * phone: "Show contact" asks the server, which answers a signed-in visitor with a verified phone.
 */
export default async function BuilderPage({ params }: PageProps) {
  const { id } = await params;
  if (!isBuilderId(id)) notFound();
  const builder = await getBuilder(id.toLowerCase());
  if (!builder) {
    // An agent is the same kind of account: a link made without knowing the kind lands on the agent's own page.
    const agent = await getAgent(id.toLowerCase());
    if (agent) redirect(agentPath(agent.id));
    notFound();
  }
  const translate = await getTranslate();
  return (
    <>
      <main id="main" className="flex-1">
        <BuilderProfile
          builder={builder}
          supabaseUrl={publicEnv.NEXT_PUBLIC_SUPABASE_URL}
          contact={
            <RevealBuilderContact
              builderId={builder.id}
              builderName={builder.name}
              reveal={revealBuilderContact}
            />
          }
          translate={translate}
          projectsHref={PROJECTS_PATH}
          exploreHref={
            getFeatureFlags().explore3d
              ? exploreHref({
                  city: null,
                  pick: null,
                  builder: builder.id,
                  project: null,
                  floors: false,
                })
              : null
          }
        />
        {/* Behind its own Suspense boundary: the save and compare buttons read the visitor's cookies. */}
        <Suspense fallback={null}>
          <BuilderListings builderId={builder.id} />
        </Suspense>
      </main>
      <SearchLinks page="builder" />
    </>
  );
}
