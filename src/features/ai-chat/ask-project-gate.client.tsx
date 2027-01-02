"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import { Sheet, SheetContent } from "@/components/patterns/sheet";
import { AiCta } from "@/components/ui/ai-cta.client";
import { AiSparkle } from "@/components/ui/ai-sparkle";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";

type AskProjectGateProps = {
  /** The chat's address with the project in it. */
  href: string;
  signedIn: boolean;
  /** The button's words, already translated. */
  label: string;
  /** The phone sign-in the modal holds, drawn by the server side (this island must not import the auth feature). */
  children: ReactNode;
};

/**
 * "Ask about this project": a link to the chat for a signed-in visitor; for a guest, a button that opens the phone
 * sign-in. It stays in place when the sign-in refreshes the page, so it remembers that the chat was asked for and goes
 * there as soon as the page says the visitor is signed in.
 */
export function AskProjectGate({ href, signedIn, label, children }: AskProjectGateProps) {
  const translate = useTranslations("ai.askSignIn");
  const common = useTranslations("common");
  const router = useRouter();
  const [wanted, setWanted] = useState(false);

  useEffect(() => {
    if (wanted && signedIn) router.push(href);
  }, [wanted, signedIn, href, router]);

  return (
    <>
      {signedIn ? (
        <Button asChild variant="secondary" size="sm">
          <AiCta name="ask" variant="outline" entrance>
            <Link href={href} className="no-underline hover:no-underline">
              <AiSparkle />
              {label}
            </Link>
          </AiCta>
        </Button>
      ) : (
        <AiCta name="ask" variant="outline" entrance>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            iconStart={<AiSparkle />}
            onClick={() => setWanted(true)}
          >
            {label}
          </Button>
        </AiCta>
      )}
      <Sheet open={wanted && !signedIn} onOpenChange={setWanted}>
        <SheetContent
          side="center"
          title={translate("title")}
          description={translate("body")}
          closeLabel={common("close")}
        >
          {children}
        </SheetContent>
      </Sheet>
    </>
  );
}
