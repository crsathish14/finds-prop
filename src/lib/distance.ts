/**
 * The distance between two points on the earth, in kilometres (haversine). Pure. The projects page uses it to keep the
 * projects within a distance of a place (WEB-BL-019).
 */

const EARTH_RADIUS_KM = 6371.0088;

type Point = { readonly lat: number; readonly lng: number };

function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

export function distanceKm(from: Point, to: Point): number {
  const latitude = radians(to.lat - from.lat);
  const longitude = radians(to.lng - from.lng);
  const half =
    Math.sin(latitude / 2) ** 2 +
    Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(longitude / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(half)));
}
