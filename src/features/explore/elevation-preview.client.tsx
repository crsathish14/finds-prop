"use client";

import { useMemo, type ReactNode } from "react";
import { ExploreCanvas } from "./explore-canvas.client";
import type { ElevationDescription } from "./elevation/schema";
import { planCity } from "./plan/world";
import type { ExplorePropertyType, ExploreProject } from "./types";

/**
 * ElevationPreview: the admin box's 3D preview of one project's building (ADR-237, plan PR 3). The project alone, one
 * tower, drawn from the description that last passed Check, with the same engine, kits and quality levels as
 * /explore (the device decides strong, normal or weak). The admin's box loads this file only when the preview is
 * opened, and the engine itself is loaded by ExploreCanvas only then, so the admin page never downloads three.js
 * otherwise. No point on a map is needed: the project is put in the middle of an empty plan.
 * Props: projectId, name, propertyType, floorCount (the N of G + N; null draws the guessed height), description,
 *   label (what the picture shows, for screen readers), fallback (shown when the device cannot draw 3D).
 */

type ElevationPreviewProps = {
  projectId: string;
  name: string;
  propertyType: string | null;
  floorCount: number | null;
  description: ElevationDescription;
  label: string;
  fallback: ReactNode;
};

/** Any point works: the plan is centred on its only project. */
const MIDDLE = { latitude: 13, longitude: 80.2 } as const;

const KINDS: readonly ExplorePropertyType[] = ["apartment", "flat", "office"];

/** The project as the scene needs it: one tower, its own floors and the description, nothing else. */
export function previewProject(
  props: Pick<
    ElevationPreviewProps,
    "projectId" | "name" | "propertyType" | "floorCount" | "description"
  >,
): ExploreProject {
  const kind = KINDS.find((known) => known === props.propertyType) ?? "apartment";
  return {
    id: props.projectId,
    slug: "preview",
    name: props.name,
    builderId: props.projectId,
    // No name on the roof: the preview shows the building only.
    builderName: "",
    propertyType: kind,
    status: "ready_to_move",
    locality: "",
    city: "",
    ...MIDDLE,
    totalUnits: null,
    landAreaAcres: null,
    towerCount: 1,
    floorCount: props.floorCount,
    possessionDate: null,
    coverPath: null,
    featured: false,
    sponsored: false,
    amenities: [],
    elevation: props.description,
  };
}

export function ElevationPreview({
  projectId,
  name,
  propertyType,
  floorCount,
  description,
  label,
  fallback,
}: ElevationPreviewProps) {
  const plan = useMemo(
    () =>
      planCity([previewProject({ projectId, name, propertyType, floorCount, description })], null),
    [projectId, name, propertyType, floorCount, description],
  );
  const view = useMemo(() => ({ projectIds: [projectId], polar: 1.15 }), [projectId]);
  // A drag turns it; the wheel stays with the page, which scrolls.
  return <ExploreCanvas plan={plan} view={view} label={label} wheel={false} fallback={fallback} />;
}
