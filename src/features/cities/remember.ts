import { CITY_COOKIE, CITY_COOKIE_MAX_AGE } from "./constants";

/**
 * Remembers the visitor's city in the browser's cookie (no sign-in needed). The one place the cookie is written: the
 * header's picker and a page that follows the city it shows both use it, then refresh the page so the server parts
 * (the header among them) follow. The server never trusts the cookie: it checks it against the listed cities.
 */
export function rememberCity(key: string): void {
  document.cookie = `${CITY_COOKIE}=${encodeURIComponent(key)}; path=/; max-age=${CITY_COOKIE_MAX_AGE}; samesite=lax`;
}
