import { Mail } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId } from "react";
import { SocialIcon } from "@/components/layout/site-footer-social";
import { Chip } from "@/components/ui/chip";
import { Icon } from "@/components/ui/icon";
import { Link } from "@/components/ui/link";

/** A 44 px round target around one icon. */
const ROUND = "size-11 justify-center px-0";

type BlogShareLinksProps = {
  /** The article's whole address and its title: what the share links carry. */
  url: string;
  title: string;
};

/**
 * "Share this article": plain links that open each service's own share page in a new tab, with the article's address and
 * title in the link. Nothing is loaded from the services until a reader follows one (no script, no widget, no
 * tracking). The email link opens the reader's own mail program. It can appear twice on one page (under the byline
 * and after the text), so its heading id comes from `useId`. Each link is a round icon button named by its service; the
 * drawings are the footer's own (SocialIcon), so no icon package or brand colour is added.
 */
export function BlogShareLinks({ url, title }: BlogShareLinksProps) {
  const translate = useTranslations("blog.article.share");
  const titleId = useId();
  const address = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  const targets = [
    {
      key: "whatsapp",
      network: "whatsapp",
      label: translate("networks.whatsapp"),
      href: `https://wa.me/?text=${text}%20${address}`,
    },
    {
      key: "facebook",
      network: "facebook",
      label: translate("networks.facebook"),
      href: `https://www.facebook.com/sharer/sharer.php?u=${address}`,
    },
    {
      key: "x",
      network: "twitter",
      label: translate("networks.x"),
      href: `https://twitter.com/intent/tweet?url=${address}&text=${text}`,
    },
    {
      key: "linkedin",
      network: "linkedin",
      label: translate("networks.linkedin"),
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${address}`,
    },
  ] as const;
  const emailHref = `mailto:?subject=${text}&body=${address}`;
  const emailLabel = translate("networks.email");
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3">
      <p id={titleId} className="text-overline text-muted">
        {translate("title")}
      </p>
      <ul className="flex flex-wrap gap-2">
        {targets.map((target) => (
          <li key={target.key}>
            <Chip asChild className={ROUND}>
              <Link
                href={target.href}
                external
                newTabLabel={translate("newTab")}
                aria-label={`${target.label} ${translate("newTab")}`}
                title={target.label}
              >
                <SocialIcon network={target.network} />
              </Link>
            </Chip>
          </li>
        ))}
        <li>
          <Chip asChild className={ROUND}>
            <Link href={emailHref} aria-label={emailLabel} title={emailLabel}>
              <Icon icon={Mail} />
            </Link>
          </Chip>
        </li>
      </ul>
    </section>
  );
}
