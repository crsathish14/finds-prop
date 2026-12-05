"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { rememberCity } from "./remember";

type CityFollowerProps = {
  /** The city the page shows now. */
  cityKey: string;
  /** The header's city (the remembered one, or the default). */
  headerKey: string;
  /** The city is in the header's list; an unlisted city leaves the cookie alone. */
  listed: boolean;
};

/**
 * Keeps the header's city with the city a page shows (owner, 5 Dec 2026). When the page moves to another city while
 * it is open, the city is remembered (as the header's picker does) and the page refreshes, so the header shows it
 * without a full reload. Nothing on the first render (a shared link does not change the visitor's city), for the
 * header's own city (the page followed the header: no loop), or for a city the header does not list. Draws nothing.
 */
export function CityFollower({ cityKey, headerKey, listed }: CityFollowerProps) {
  const router = useRouter();
  const seen = useRef(cityKey);
  useEffect(() => {
    const before = seen.current;
    seen.current = cityKey;
    if (cityKey === before || cityKey === headerKey || !listed) return;
    rememberCity(cityKey);
    router.refresh();
  }, [cityKey, headerKey, listed, router]);
  return null;
}
