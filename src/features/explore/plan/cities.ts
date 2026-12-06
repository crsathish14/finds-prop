import type { ExploreCityKey } from "../types";
import type { LatLng } from "./place";

/**
 * The hand-drawn ground of each city (plan section 2.4, owner's decision 4 Dec 2026: stylised, no map data, no
 * OpenStreetMap). A handful of points typed by hand for the coastline, the river and three to five main roads. Rough
 * on purpose: the ground is a backdrop, not a map. A new city needs its middle, a name and these few lines (about an
 * hour of work); its area names come from the projects themselves.
 */

export type GroundLineKind = "coast" | "river" | "road";

export type GroundLine = {
  kind: GroundLineKind;
  /** Only for reading this file; never shown. */
  name: string;
  points: readonly LatLng[];
};

export type CityGround = {
  key: ExploreCityKey;
  /** The city's name as it is written everywhere (a proper name, the same in every language). */
  name: string;
  /** Used when the city has no projects with a map point yet. */
  middle: LatLng;
  /** Where the sea is, seen from the coastline: the side the water is drawn on. */
  sea: "east" | null;
  lines: readonly GroundLine[];
};

const at = (latitude: number, longitude: number): LatLng => ({ latitude, longitude });

export const CHENNAI: CityGround = {
  key: "chennai",
  name: "Chennai",
  middle: at(12.95, 80.2),
  sea: "east",
  lines: [
    {
      kind: "coast",
      name: "Bay of Bengal shore",
      points: [
        at(13.23, 80.33),
        at(13.11, 80.3),
        at(13.05, 80.284),
        at(13.0, 80.273),
        at(12.95, 80.262),
        at(12.87, 80.252),
        at(12.79, 80.25),
        at(12.7, 80.23),
        at(12.62, 80.2),
      ],
    },
    {
      kind: "river",
      name: "Adyar river",
      points: [
        at(13.013, 80.279),
        at(13.018, 80.255),
        at(13.02, 80.238),
        at(13.022, 80.222),
        at(13.01, 80.19),
        at(12.99, 80.15),
      ],
    },
    {
      kind: "road",
      name: "OMR",
      points: [
        at(13.006, 80.247),
        at(12.94, 80.236),
        at(12.9, 80.228),
        at(12.845, 80.226),
        at(12.79, 80.222),
        at(12.7, 80.21),
      ],
    },
    {
      kind: "road",
      name: "ECR",
      points: [
        at(12.985, 80.258),
        at(12.95, 80.255),
        at(12.87, 80.246),
        at(12.79, 80.243),
        at(12.7, 80.226),
      ],
    },
    {
      kind: "road",
      name: "GST Road",
      points: [
        at(13.007, 80.212),
        at(12.968, 80.15),
        at(12.925, 80.118),
        at(12.89, 80.08),
        at(12.845, 80.06),
        at(12.78, 80.0),
      ],
    },
    {
      kind: "road",
      name: "Inner Ring Road",
      points: [
        at(13.007, 80.212),
        at(13.05, 80.211),
        at(13.07, 80.195),
        at(13.088, 80.21),
        at(13.12, 80.23),
      ],
    },
    {
      kind: "road",
      name: "Velachery Tambaram Road",
      points: [at(12.98, 80.22), at(12.95, 80.2), at(12.92, 80.15), at(12.925, 80.118)],
    },
  ],
};

export const MADURAI: CityGround = {
  key: "madurai",
  name: "Madurai",
  middle: at(9.925, 78.12),
  sea: null,
  lines: [
    {
      kind: "river",
      name: "Vaigai river",
      points: [
        at(9.96, 78.03),
        at(9.945, 78.06),
        at(9.935, 78.09),
        at(9.928, 78.115),
        at(9.925, 78.135),
        at(9.915, 78.16),
        at(9.9, 78.19),
        at(9.88, 78.23),
      ],
    },
    {
      kind: "road",
      name: "Ring Road",
      points: [
        at(9.89, 78.06),
        at(9.87, 78.11),
        at(9.88, 78.16),
        at(9.915, 78.195),
        at(9.955, 78.19),
        at(9.975, 78.145),
        at(9.97, 78.1),
      ],
    },
    {
      kind: "road",
      name: "Melur Road",
      points: [at(9.93, 78.13), at(9.96, 78.17), at(9.99, 78.21), at(10.03, 78.26)],
    },
    {
      kind: "road",
      name: "Dindigul Road",
      points: [at(9.93, 78.11), at(9.96, 78.08), at(9.99, 78.05), at(10.04, 78.01)],
    },
    {
      kind: "road",
      name: "Tirumangalam Road",
      points: [at(9.915, 78.11), at(9.89, 78.08), at(9.86, 78.05), at(9.82, 78.02)],
    },
    {
      kind: "road",
      name: "Rameswaram Road",
      points: [at(9.915, 78.13), at(9.89, 78.17), at(9.86, 78.2), at(9.83, 78.24)],
    },
  ],
};

export const CITY_GROUNDS: Record<ExploreCityKey, CityGround> = {
  chennai: CHENNAI,
  madurai: MADURAI,
};

/** The city key for a city name ("Chennai", " chennai ") or null for a city we cannot draw yet. */
export function cityKeyOf(name: string | null | undefined): ExploreCityKey | null {
  const key = (name ?? "").trim().toLowerCase();
  return key === "chennai" || key === "madurai" ? key : null;
}
