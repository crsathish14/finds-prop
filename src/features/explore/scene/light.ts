import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PCFShadowMap,
  SRGBColorSpace,
  WebGLRenderer,
  type Scene,
} from "three";
import type { QualitySettings } from "../quality";
import type { ScenePalette } from "./colours";

/**
 * Light and atmosphere (ADR-234, a day-one foundation): sRGB output, ACES tone mapping, a sky-coloured background with
 * matching fog, a hemisphere light for the sky and a warm sun. Soft shadows only on strong devices. Room is kept for
 * later steps (corner shadows, sky and haze, evening light) without changing callers.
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
};

export function addLights(
  scene: Scene,
  palette: ScenePalette,
  quality: QualitySettings,
): SceneLights {
  scene.background = palette.sky.clone();
  scene.fog = new Fog(palette.fog.clone(), 800, 4000);
  const sky = new HemisphereLight(palette["hemi-sky"], palette["hemi-ground"], 1.25);
  scene.add(sky);
  const sun = new DirectionalLight(palette.sun, 2.4);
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
    sun.position.set(east - reach * 0.55, reach * 1.1, south + reach * 0.75);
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
  return { sun, follow };
}

/** Fog that keeps up with the zoom: far views fade the edge of the world, near views stay clear. */
export function fitFog(scene: Scene, radius: number): void {
  if (scene.fog instanceof Fog) {
    scene.fog.near = radius * 1.2;
    scene.fog.far = radius * 4.5 + 600;
  }
}
