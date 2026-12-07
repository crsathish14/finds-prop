import type { Metadata } from "next";
import { LegalPage, getLegalDocument, legalMetadata } from "@/features/legal";
import { getTranslate } from "@/features/site";

export async function generateMetadata(): Promise<Metadata> {
  const [translate, document] = await Promise.all([getTranslate(), getLegalDocument("refund")]);
  return legalMetadata("refund", translate, document);
}

/**
 * The refund policy page (ADR-240): the shared legal reading layout with the text the admin published, or the text in
 * code until there is one.
 */
export default async function Page() {
  const document = await getLegalDocument("refund");
  return (
    <main id="main" className="flex-1">
      <LegalPage kind="refund" document={document} />
    </main>
  );
}
