"use client";

import { useTranslations } from "next-intl";
import Script from "next/script";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/cn";
import {
  MEASUREMENT_ID,
  readChoice,
  serverChoice,
  subscribeChoice,
  writeChoice,
  type AnalyticsChoice,
} from "./consent";

const GTAG_SRC = "https://www.googletagmanager.com/gtag/js";

function useChoice(): AnalyticsChoice | null {
  return useSyncExternalStore(subscribeChoice, readChoice, serverChoice);
}

/**
 * The Google Analytics 4 tag (ADR-230), loaded only after the visitor accepted. Page views of client-side navigation
 * are counted by GA4's enhanced measurement ("page changes based on browser history events"), so nothing here
 * watches the router. Ad features are switched off: no Google signals and no ad personalisation, and nothing about
 * the visitor (name, phone, email, chat text) is ever pushed; only the page address and title GA4 reads itself.
 */
function GoogleTag({ measurementId }: { measurementId: string }) {
  const config = JSON.stringify({
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const source = GTAG_SRC + "?id=" + measurementId;
  const setup =
    "window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}" +
    "gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});" +
    "gtag('js',new Date());gtag('config','" +
    measurementId +
    "'," +
    config +
    ");";
  return (
    <>
      <Script src={source} strategy="afterInteractive" />
      <Script id="ga4-config" strategy="afterInteractive">
        {setup}
      </Script>
    </>
  );
}

export interface AnalyticsBannerViewProps {
  /** Phones in the public pages have the bottom bar; the banner sits above it. */
  aboveBottomBar: boolean;
  onAccept: () => void;
  onReject: () => void;
}

/** The first-visit question about analytics cookies. Not a dialog: the page stays usable while it is open. */
export function AnalyticsBannerView({
  aboveBottomBar,
  onAccept,
  onReject,
}: AnalyticsBannerViewProps) {
  const translate = useTranslations("analytics.banner");
  return (
    <div
      role="region"
      aria-label={translate("label")}
      data-slot="analytics-banner"
      className={cn(
        "pointer-events-none fixed inset-x-4 bottom-5 z-menu",
        aboveBottomBar && "max-md:bottom-(--bottombar-h)",
      )}
    >
      <div
        className={cn(
          "pointer-events-auto mx-auto flex max-w-3xl flex-col gap-3 rounded-xl border border-line-strong bg-surface p-4 shadow-pop md:flex-row md:items-center md:gap-5",
          aboveBottomBar && "max-md:mb-3",
        )}
      >
        <Text className="flex-1 text-small">
          {translate("text")} <Link href="/cookies">{translate("learnMore")}</Link>
        </Text>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onReject}>
            {translate("reject")}
          </Button>
          <Button variant="primary" size="sm" onClick={onAccept}>
            {translate("accept")}
          </Button>
        </div>
      </div>
    </div>
  );
}

export interface AnalyticsHostProps {
  measurementId: string;
  aboveBottomBar?: boolean;
}

/**
 * What the public layouts render when a measurement id is set (production only): the banner until the visitor has
 * answered, and the tag once they accepted. An id that is not a GA4 id renders nothing.
 */
export function AnalyticsHost({ measurementId, aboveBottomBar = false }: AnalyticsHostProps) {
  const choice = useChoice();
  if (!MEASUREMENT_ID.test(measurementId)) return null;
  if (choice === "accepted") return <GoogleTag measurementId={measurementId} />;
  if (choice === "rejected") return null;
  return (
    <AnalyticsBannerView
      aboveBottomBar={aboveBottomBar}
      onAccept={() => writeChoice("accepted")}
      onReject={() => writeChoice("rejected")}
    />
  );
}

/**
 * On the cookies page: what the visitor chose, and a button to change it. Turning analytics off takes effect from the
 * next page load (the tag already running cannot be unloaded), so the page reloads.
 */
export function AnalyticsChoiceControl() {
  const translate = useTranslations("analytics.choice");
  const choice = useChoice();
  const accepted = choice === "accepted";
  return (
    <section
      aria-labelledby="analytics-choice-title"
      className="flex flex-col gap-3 rounded-xl border border-line p-4 md:flex-row md:items-center md:gap-5"
    >
      <div className="flex-1">
        <Text id="analytics-choice-title" className="font-semibold">
          {translate("title")}
        </Text>
        <Text className="text-small">{translate(accepted ? "on" : "off")}</Text>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => {
          writeChoice(accepted ? "rejected" : "accepted");
          if (accepted) window.location.reload();
        }}
      >
        {translate(accepted ? "turnOff" : "turnOn")}
      </Button>
    </section>
  );
}
