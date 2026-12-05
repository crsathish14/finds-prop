/**
 * How near and how far the 3D view's camera sees (its clip planes), as plain numbers so they are unit tested.
 *
 * The depth buffer tells two surfaces apart only if they are further apart than its step at that distance, and the
 * step grows with the square of the distance divided by the near plane. A fixed 1 m near plane gave a step of about
 * 2 cm at 600 m, where a flight's hop takes the camera, so the site's flat parts (a few cm apart) flickered. The near
 * plane now moves with the camera's distance from its focus: the step at the focus stays a few millimetres at
 * project and builder distance, and nothing the camera looks at comes nearer than the near plane.
 */

/** Bits in the depth buffer WebGL gives on phones and computers. */
export const DEPTH_BITS = 24;
/** The near plane, as a share of the camera's distance from its focus. */
export const NEAR_SHARE = 1 / 40;
/** The nearest and the farthest the near plane may be, in metres. */
export const NEAR_MIN = 0.5;
export const NEAR_MAX = 250;
/** The far plane never comes nearer than this, in metres (the city's edge stays drawn, under the fog). */
export const FAR_MIN = 6000;

export type ClipPlanes = { near: number; far: number };

/** The clip planes for a camera standing `radius` metres from its focus. */
export function clipPlanes(radius: number): ClipPlanes {
  const near = Math.min(Math.max(radius * NEAR_SHARE, NEAR_MIN), NEAR_MAX);
  return { near, far: Math.max(radius * 8, FAR_MIN) };
}

/**
 * The smallest gap, in metres, the depth buffer tells apart at `distance` metres from the camera: one step of the
 * stored depth, which is (far / (far - near)) * (1 - near / distance), scaled from 0..1 to 2^bits values.
 */
export function depthStep(distance: number, planes: ClipPlanes, bits: number = DEPTH_BITS): number {
  const { near, far } = planes;
  return (distance * distance * (far - near)) / (far * near * 2 ** bits);
}
