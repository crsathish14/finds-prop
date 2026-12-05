import { readChoice } from "./consent";

/**
 * One Google Analytics event (ADR-230, ADR-235), sent only after the visitor accepted analytics and only where the
 * tag is loaded (production with a measurement id): otherwise nothing happens. Never pass personal data; names and
 * values are the code's own (a step of the 3D view, a project's slug).
 */
export function trackAnalyticsEvent(
  name: string,
  params: Record<string, string | number | boolean> = {},
): void {
  if (typeof window === "undefined" || readChoice() !== "accepted") return;
  const tag = (window as Window & { gtag?: (...args: unknown[]) => void }).gtag;
  if (typeof tag === "function") tag("event", name, params);
}
