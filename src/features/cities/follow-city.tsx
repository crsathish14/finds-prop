import { CityFollower } from "./city-follower.client";
import { getListedCities } from "./queries";
import { getSelectedCity } from "./selected";

/**
 * For a page that moves between cities while it is open (Explore in 3D's clouds links and steps): the header's city
 * follows the city the page shows, when the header lists it. Reads the cookie, so it sits inside a Suspense boundary.
 */
export async function FollowShownCity({ cityKey }: { cityKey: string }) {
  const [header, listed] = await Promise.all([getSelectedCity(), getListedCities()]);
  return (
    <CityFollower
      cityKey={cityKey}
      headerKey={header.key}
      listed={listed.some((city) => city.key === cityKey)}
    />
  );
}
