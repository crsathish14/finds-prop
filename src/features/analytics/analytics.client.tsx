"use client";

import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import Script from "next/script";
import { Suspense, useEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Link } from "@/components/ui/link";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/cn";
import {
  MEASUREMENT_ID,
  PIXEL_ID,
  readChoice,
  rejectForThisTab,
  serverChoice,
  subscribeChoice,
  writeChoice,
  type AnalyticsChoice,
} from "./consent";
import { MetaContactClicks } from "./meta-events.client";

const GTAG_SRC = "https://www.googletagmanager.com/gtag/js";
const FBEVENTS_SRC = "https://connect.facebook.net/en_US/fbevents.js";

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

type Fbq = (...args: unknown[]) => void;

/** The page last counted as a Meta PageView in this visit: kept outside the component, so it survives a layout change. */
let lastPixelPage: string | null = null;

/** Test helper: forget which page was counted last. */
export function resetPixelPageForTests(): void {
  lastPixelPage = null;
}

/**
 * Counts a Meta PageView on every client-side page change (ADR-243). The setup script counts the page the Pixel was
 * loaded on, so the first run only remembers that page. The address is read from the browser (the language rewrite
 * can make the router's pathname differ); the router's pathname and query only say when to look.
 */
function MetaPixelPageViews() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  useEffect(() => {
    const page = window.location.pathname + window.location.search;
    if (lastPixelPage === null) {
      lastPixelPage = page;
      return;
    }
    if (page === lastPixelPage) return;
    lastPixelPage = page;
    const fbq = (window as Window & { fbq?: Fbq }).fbq;
    if (typeof fbq === "function") fbq("track", "PageView");
  }, [pathname, searchParams]);
  return null;
}

/**
 * The Meta Pixel (ADR-243), loaded only after the visitor accepted, for Meta ads (retargeting and lookalike audiences).
 * The setup script is Meta's standard fbq queue without its script tag (next/script loads fbevents.js) and without the
 * noscript image. Advanced matching is off (owner, 12 Dec 2026): `autoConfig` is switched off before `init`, so the
 * Pixel reads no buttons or forms, and `init` gets no user data. Meta's own history watching is switched off
 * (`disablePushState`), so MetaPixelPageViews counts each page change once. Nothing about the visitor (name, phone,
 * email, chat text) is ever passed. A real Call or WhatsApp link pressed while it is loaded counts as a `Contact`
 * (ADR-244).
 */
function MetaPixel({ pixelId }: { pixelId: string }) {
  const setup =
    "!function(f){if(f.fbq)return;var n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};" +
    "if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[]}(window);" +
    "fbq.disablePushState=true;fbq('set','autoConfig',false,'" +
    pixelId +
    "');fbq('init','" +
    pixelId +
    "');fbq('track','PageView');";
  return (
    <>
      <Script id="meta-pixel-setup" strategy="afterInteractive">
        {setup}
      </Script>
      <Script src={FBEVENTS_SRC} strategy="afterInteractive" />
      <Suspense fallback={null}>
        <MetaPixelPageViews />
      </Suspense>
      <MetaContactClicks />
    </>
  );
}

export interface AnalyticsBannerViewProps {
  /** Phones in the public pages have the bottom bar; the banner sits above it. */
  aboveBottomBar: boolean;
  onAccept: () => void;
  onReject: () => void;
}

/** The first-visit question about analytics and advertising cookies. Not a dialog: the page stays usable while it is open. */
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
  /** The GA4 measurement id (ADR-230). */
  measurementId?: string | undefined;
  /** The Meta Pixel id (ADR-243). */
  pixelId?: string | undefined;
  aboveBottomBar?: boolean;
}

/**
 * What the public layouts render when a measurement id or a Pixel id is set (production only): the banner until the
 * visitor has answered, and the tags once they accepted. One answer covers both (owner, 12 Dec 2026). A Reject is kept
 * in this tab only, so a new tab asks again (owner, 16 Dec 2026). An id that does not look right is left out; with
 * neither, nothing renders.
 */
export function AnalyticsHost({
  measurementId,
  pixelId,
  aboveBottomBar = false,
}: AnalyticsHostProps) {
  const choice = useChoice();
  const googleId = measurementId && MEASUREMENT_ID.test(measurementId) ? measurementId : null;
  const metaId = pixelId && PIXEL_ID.test(pixelId) ? pixelId : null;
  if (!googleId && !metaId) return null;
  if (choice === "accepted") {
    return (
      <>
        {googleId ? <GoogleTag measurementId={googleId} /> : null}
        {metaId ? <MetaPixel pixelId={metaId} /> : null}
      </>
    );
  }
  if (choice === "rejected") return null;
  return (
    <AnalyticsBannerView
      aboveBottomBar={aboveBottomBar}
      onAccept={() => writeChoice("accepted")}
      onReject={() => rejectForThisTab()}
    />
  );
}

/**
 * On the cookies page: what the visitor chose, and a button to change it. Turning analytics and advertising off takes
 * effect from the next page load (the tags already running cannot be unloaded), so the page reloads.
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
