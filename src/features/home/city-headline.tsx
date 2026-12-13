import { Suspense, type ReactNode } from "react";
import { getChosenCity } from "@/features/cities";

/**
 * The words of the homepage headline for the city the visitor chose in the header (owner, 24 Nov). The
 * city is a cookie, so the words are read behind their own Suspense boundary and the rest of the page
 * stays in the static shell. Only the headline's words sit inside the boundary: the heading, the search
 * bar and the sponsor strip around them are mounted once and never reload when the city is read (owner,
 * 9 Dec). The fallback is the words for the site's own region, which is what the shell holds and what
 * the page shows until the city is read; it fills the same box, so nothing moves when the words swap.
 * `render` gets the name to put in the headline: the chosen city, or undefined when none was chosen,
 * so the site's region is used (as before the header picker).
 */
export function CityHeadline({
  siteRegion,
  render,
}: {
  siteRegion: string | undefined;
  render: (regionName: string | undefined) => ReactNode;
}) {
  return (
    <Suspense fallback={render(siteRegion)}>
      <CityHeadlineReader render={render} />
    </Suspense>
  );
}

async function CityHeadlineReader({
  render,
}: {
  render: (regionName: string | undefined) => ReactNode;
}) {
  const chosen = await getChosenCity();
  return render(chosen?.name);
}
