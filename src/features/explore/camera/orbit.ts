/**
 * The camera of the 3D view as plain numbers (ADR-234): it circles a focus point at a distance (radius), turned
 * around the up axis (azimuth) and tilted down from straight above (polar). Pure: no three.js, so the limits and the
 * flights are unit tested. The scene turns this into a three.js camera each frame.
 */

export type Orbit = {
  focusX: number;
  focusY: number;
  focusZ: number;
  radius: number;
  /** Radians around the up axis; 0 looks north from the south. */
  azimuth: number;
  /** Radians from straight above: 0.15 is nearly overhead, 1.45 nearly level with the ground. */
  polar: number;
};

export type OrbitLimits = {
  minRadius: number;
  maxRadius: number;
  minPolar: number;
  maxPolar: number;
};

export const DEFAULT_LIMITS: OrbitLimits = {
  minRadius: 30,
  maxRadius: 2600,
  minPolar: 0.15,
  maxPolar: 1.45,
};

/**
 * How far out the camera may go for a city whose whole view is `cityRadius` away (ADR-235, step 6): twice that, and
 * never less than the default, so there is always room to rise into the clouds.
 */
export function limitsFor(cityRadius: number): OrbitLimits {
  return { ...DEFAULT_LIMITS, maxRadius: Math.max(DEFAULT_LIMITS.maxRadius, cityRadius * 2) };
}

/**
 * How deep the camera is in the clouds, 0 to 1: nothing up to 1.3 times the city's whole view, full at the farthest
 * the camera may go. The page fades the clouds in by it and offers the other city when it is deep enough.
 */
export function cloudShare(radius: number, cityRadius: number, maxRadius: number): number {
  const start = Math.min(cityRadius * 1.3, maxRadius * 0.9);
  if (maxRadius <= start) return 0;
  return clamp((radius - start) / (maxRadius - start), 0, 1);
}

/** The lowest the camera may go, in metres above the ground. */
export const MIN_CAMERA_HEIGHT = 4;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** Keeps an orbit inside its limits, and the camera above the ground. */
export function clampOrbit(orbit: Orbit, limits: OrbitLimits = DEFAULT_LIMITS): Orbit {
  const radius = clamp(orbit.radius, limits.minRadius, limits.maxRadius);
  let polar = clamp(orbit.polar, limits.minPolar, limits.maxPolar);
  // Never under the ground: the camera's height is focusY + radius * cos(polar).
  const height = orbit.focusY + radius * Math.cos(polar);
  if (height < MIN_CAMERA_HEIGHT) {
    const lowest = Math.acos(clamp((MIN_CAMERA_HEIGHT - orbit.focusY) / radius, -1, 1));
    polar = Math.min(polar, lowest);
  }
  return { ...orbit, radius, polar };
}

/** Where the camera stands for an orbit. */
export function cameraPosition(orbit: Orbit): { east: number; up: number; south: number } {
  const across = orbit.radius * Math.sin(orbit.polar);
  return {
    east: orbit.focusX + across * Math.sin(orbit.azimuth),
    up: orbit.focusY + orbit.radius * Math.cos(orbit.polar),
    south: orbit.focusZ + across * Math.cos(orbit.azimuth),
  };
}

/** A drag of the pointer, in pixels, turns the camera: sideways turns around, up and down tilts. */
export function dragOrbit(orbit: Orbit, dx: number, dy: number, limits = DEFAULT_LIMITS): Orbit {
  const speed = 0.006;
  return clampOrbit(
    { ...orbit, azimuth: orbit.azimuth - dx * speed, polar: orbit.polar - dy * speed },
    limits,
  );
}

/** Zooms by a factor (below 1 comes closer), within the limits. */
export function zoomOrbit(orbit: Orbit, factor: number, limits = DEFAULT_LIMITS): Orbit {
  return clampOrbit({ ...orbit, radius: orbit.radius * factor }, limits);
}

/** The wheel's delta as a zoom factor: one notch is about 10 %. */
export function wheelFactor(deltaY: number): number {
  return Math.exp(clamp(deltaY, -400, 400) * 0.001);
}

/** The shortest turn from one angle to another, so a flight never spins the long way round. */
export function shortestTurn(from: number, to: number): number {
  const full = Math.PI * 2;
  let turn = (to - from) % full;
  if (turn > Math.PI) turn -= full;
  if (turn < -Math.PI) turn += full;
  return turn;
}

/** Ease in and out (smooth start and stop). */
export function easeInOut(share: number): number {
  const time = clamp(share, 0, 1);
  return time < 0.5 ? 4 * time * time * time : 1 - Math.pow(-2 * time + 2, 3) / 2;
}

export type Flight = {
  from: Orbit;
  to: Orbit;
  /** Milliseconds. */
  duration: number;
  /** Extra height (added to the radius) at the middle of the flight; grows with the distance flown. */
  hop: number;
};

/** The usual length of a flight, in milliseconds. */
export const FLIGHT_MS = 2200;

/** A flight from one orbit to another, with a hop up that grows with how far the focus moves. */
export function planFlight(from: Orbit, to: Orbit, duration = FLIGHT_MS): Flight {
  const distance = Math.hypot(to.focusX - from.focusX, to.focusZ - from.focusZ);
  return {
    from,
    to: { ...to, azimuth: from.azimuth + shortestTurn(from.azimuth, to.azimuth) },
    duration,
    hop: Math.min(distance * 0.35, 900),
  };
}

/** Where the camera is at a moment of the flight (milliseconds since it started). */
export function flightAt(flight: Flight, elapsed: number): Orbit {
  const share = flight.duration <= 0 ? 1 : elapsed / flight.duration;
  // At the end the camera is exactly where it was sent (no rounding left over from the hop).
  if (share >= 1) return { ...flight.to };
  const eased = easeInOut(share);
  const mix = (from: number, to: number) => from + (to - from) * eased;
  const hop = Math.sin(Math.PI * clamp(share, 0, 1)) * flight.hop;
  return {
    focusX: mix(flight.from.focusX, flight.to.focusX),
    focusY: mix(flight.from.focusY, flight.to.focusY),
    focusZ: mix(flight.from.focusZ, flight.to.focusZ),
    radius: mix(flight.from.radius, flight.to.radius) + hop,
    azimuth: mix(flight.from.azimuth, flight.to.azimuth),
    polar: mix(flight.from.polar, flight.to.polar),
  };
}

/** True once a flight has reached its end. */
export function flightDone(flight: Flight, elapsed: number): boolean {
  return elapsed >= flight.duration;
}

/**
 * The orbit that shows a box of the ground (min/max x and z, and its height) whole, for a camera with the given
 * vertical field of view (degrees) and screen shape (width / height).
 */
export function frameBox(
  box: { minX: number; maxX: number; minZ: number; maxZ: number; height?: number },
  fieldOfView: number,
  aspect: number,
  view: { azimuth?: number; polar?: number } = {},
  limits: OrbitLimits = DEFAULT_LIMITS,
): Orbit {
  const width = Math.max(box.maxX - box.minX, 20);
  const depth = Math.max(box.maxZ - box.minZ, 20);
  const height = box.height ?? 0;
  const span = Math.max(width, depth, height * 1.2);
  const vertical = (fieldOfView * Math.PI) / 180 / 2;
  const horizontal = Math.atan(Math.tan(vertical) * Math.max(aspect, 0.3));
  const fit = Math.min(vertical, horizontal);
  return clampOrbit(
    {
      focusX: (box.minX + box.maxX) / 2,
      focusY: Math.min(height * 0.25, 40),
      focusZ: (box.minZ + box.maxZ) / 2,
      radius: (span / 2 / Math.tan(fit)) * 1.15,
      azimuth: view.azimuth ?? 0,
      polar: view.polar ?? 0.95,
    },
    limits,
  );
}
