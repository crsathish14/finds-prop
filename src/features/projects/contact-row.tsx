import { Download, MessageCircle, Phone } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";
import { metaContactAttributes } from "@/features/analytics";
import type { ContactLinks } from "./view";

/**
 * Call, WhatsApp and Brochure under a project's photos, as real links: this is what a visitor signed in with a
 * phone is given (a guest gets `ProjectContactGate`, which holds no number and no address). Each button is
 * drawn only when the project has what it leads to; with none of them nothing is drawn.
 */
export function ProjectContactRow({
  contact,
  brochureSource,
  slug,
}: {
  contact: ContactLinks;
  /** The project's slug, for the Meta `Contact` a press counts (ADR-244). */
  slug?: string | undefined;
  /** The address of the brochure, when the project has one. */
  brochureSource?: string | null | undefined;
}) {
  const translate = useTranslations("projects.page");
  const newTab = useTranslations("common")("opensInNewTab");
  if (contact.call === null && brochureSource == null) return null;
  return (
    <div className="flex flex-wrap gap-3" data-slot="project-contact-row">
      {contact.call === null ? null : (
        <Button asChild variant="primary">
          <Link
            href={contact.call}
            className="text-on-primary no-underline hover:text-on-primary"
            {...metaContactAttributes("call", "project", slug)}
          >
            <Icon icon={Phone} size="sm" />
            {translate("actions.call")}
          </Link>
        </Button>
      )}
      {contact.whatsapp === null ? null : (
        <Button asChild variant="secondary">
          <Link
            href={contact.whatsapp}
            external
            newTabLabel={newTab}
            className="text-primary no-underline hover:text-primary"
            {...metaContactAttributes("whatsapp", "project", slug)}
          >
            <Icon icon={MessageCircle} size="sm" />
            {translate("actions.whatsapp")}
          </Link>
        </Button>
      )}
      {brochureSource == null ? null : (
        <Button asChild variant="secondary">
          <Link
            href={brochureSource}
            external
            newTabLabel={newTab}
            className="text-primary no-underline hover:text-primary"
          >
            <Icon icon={Download} size="sm" />
            {translate("actions.brochure")}
          </Link>
        </Button>
      )}
    </div>
  );
}
