import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PCFShadowMap,
  SRGBColorSpace,
  WebGLRenderer,
  type Scene,
  type Texture,
} from "three";
import type { QualitySettings } from "../quality";
import type { ScenePalette } from "./colours";
import { SKY_SIZE, SUN_OFFSET, skyBands, skyTexture } from "./sky";

/**
 * Light and atmosphere (ADR-234, a day-one foundation): sRGB output, ACES tone mapping, a sky-coloured background with
 * matching fog, a hemisphere light for the sky and a warm sun. Soft shadows only on strong devices.
 *
 * The evening (plan step 7, strong devices only): a dusk-blue sky and fog, a dimmer blue hemisphere light and a cool,
 * low moon in place of the sun, so the walls darken and the lit windows and street lights (which glow on their own)
 * stand out. It is fixed when the scene starts: nothing fades or flickers.
 *
 * The real-looking finish (plan step 7, strong devices only): the plain sky colour becomes a sky gradient with a glow
 * round the sun or moon (scene/sky.ts) whose horizon is the fog's colour, so the city's fogged edge melts into a haze;
 * the haze starts a little nearer; and the day's hemisphere light is a little weaker, because walls and glass now
 * also take light from the sky they reflect.
 */

export function makeRenderer(canvas: HTMLCanvasElement, quality: QualitySettings): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: quality.antialias,
    powerPreference: quality.level === "weak" ? "low-power" : "high-performance",
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = quality.shadows;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(globalThis.devicePixelRatio || 1, quality.maxPixelRatio));
  return renderer;
}

export type SceneLights = {
  sun: DirectionalLight;
  /** Keeps the sun (and its shadow box) over what the camera looks at. */
  follow: (east: number, south: number, reach: number) => void;
  /** Frees the sky picture, if one was made. */
  dispose: () => void;
};

/** How the scene is lit: by day, or in the evening (only when the quality level allows it). */
export type LightMode = "day" | "evening";

/** The hemisphere light's strength by day: plain, and with the real-looking finish (which adds the sky's light). */
export const DAY_SKY_LIGHT = 1.25;
export const REAL_DAY_SKY_LIGHT = 1.05;

export function addLights(
  scene: Scene,
  palette: ScenePalette,
  quality: QualitySettings,
  mode: LightMode = "day",
): SceneLights {
  const evening = mode === "evening";
  let skyPicture: Texture | null = null;
  if (quality.realistic) {
    skyPicture = skyTexture(skyBands(palette, mode), SKY_SIZE, 0);
    scene.background = skyPicture;
  } else {
    scene.background = (evening ? palette["night-sky"] : palette.sky).clone();
  }
  scene.fog = new Fog((evening ? palette["night-fog"] : palette.fog).clone(), 800, 4000);
  const sky = evening
    ? new HemisphereLight(palette["night-hemi-sky"], palette["night-hemi-ground"], 0.7)
    : new HemisphereLight(
        palette["hemi-sky"],
        palette["hemi-ground"],
        quality.realistic ? REAL_DAY_SKY_LIGHT : DAY_SKY_LIGHT,
      );
  scene.add(sky);
  const sun = evening
    ? new DirectionalLight(palette.moon, 0.55)
    : new DirectionalLight(palette.sun, 2.4);
  sun.castShadow = quality.shadows;
  if (quality.shadows) {
    sun.shadow.mapSize.set(quality.shadowMapSize, quality.shadowMapSize);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.6;
    sun.shadow.radius = 3;
  }
  scene.add(sun);
  scene.add(sun.target);
  const follow = (east: number, south: number, reach: number) => {
    sun.position.set(
      east + reach * SUN_OFFSET.east,
      reach * SUN_OFFSET.up,
      south + reach * SUN_OFFSET.south,
    );
    sun.target.position.set(east, 0, south);
    if (quality.shadows) {
      const half = Math.min(Math.max(reach * 0.7, 60), 900);
      const camera = sun.shadow.camera;
      camera.left = -half;
      camera.right = half;
      camera.top = half;
      camera.bottom = -half;
      camera.near = 1;
      camera.far = reach * 4;
      camera.updateProjectionMatrix();
    }
  };
  follow(0, 0, 400);
  return { sun, follow, dispose: () => skyPicture?.dispose() };
}

/** Where the fog starts, as a share of the camera's distance: plain, and with the real-looking finish's haze. */
export const FOG_NEAR_SHARE = 1.2;
export const HAZE_NEAR_SHARE = 0.85;

/**
 * Where the fog starts and where it is full, for a camera `radius` metres from its focus. The far edge is the same
 * with or without the haze, and always nearer than the camera's far plane (camera/clip.ts), so the city's edge is
 * still drawn, fully fogged, where it meets the sky.
 */
export function fogRange(radius: number, haze = false): { near: number; far: number } {
  return { near: radius * (haze ? HAZE_NEAR_SHARE : FOG_NEAR_SHARE), far: radius * 4.5 + 600 };
}

/** Fog that keeps up with the zoom: far views fade the edge of the world, near views stay clear. */
export function fitFog(scene: Scene, radius: number, haze = false): void {
  if (scene.fog instanceof Fog) {
    const range = fogRange(radius, haze);
    scene.fog.near = range.near;
    scene.fog.far = range.far;
  }
}
