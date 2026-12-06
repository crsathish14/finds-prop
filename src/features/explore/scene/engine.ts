import { PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, type WebGLRenderer } from "three";
import { clipPlanes } from "../camera/clip";
import { Gestures } from "../camera/gestures";
import {
  cameraPosition,
  clampOrbit,
  cloudShare,
  DEFAULT_LIMITS,
  dragOrbit,
  flightAt,
  flightDone,
  frameBox,
  limitsFor,
  planFlight,
  wheelFactor,
  zoomOrbit,
  type Flight,
  type Orbit,
  type OrbitLimits,
} from "../camera/orbit";
import { FLOOR_SPREAD, type FloorMark } from "../plan/floors";
import { FLOOR_HEIGHT, GROUND_FLOOR_HEIGHT } from "../plan/shape";
import type { CityPlan } from "../plan/world";
import type { QualitySettings } from "../quality";
import { pickOf, type PickInfo } from "./batches";
import { closeFloors, floorPoint, openFloors, pickFloor, type OpenFloors } from "./floors";
import { readPalette } from "./colours";
import { addLights, fitFog, makeRenderer, type SceneLights } from "./light";
import { makeKitbag, type Kitbag } from "./materials";
import { disposeWorld, drawWorld, type DrawnWorld } from "./world";

/**
 * The 3D view's engine (ADR-234): one renderer, scene and camera on a canvas; the camera orbits a focus and flies
 * between views; drag turns, pinch and wheel zoom, a tap picks what is under it. It draws only while something
 * moves, so a still scene costs nothing, and its slow turn stops while the canvas is off screen (a phone's battery;
 * browsers already stop drawing in hidden tabs). The page and the Design Lab drive it; it holds no page state.
 */

export type EngineOptions = {
  canvas: HTMLCanvasElement;
  quality: QualitySettings;
  /** The element the colour tokens are read from (document.documentElement). */
  tokens: Element | null;
  /**
   * Draw the evening: lit windows, street lights and a dusk sky (plan step 7). Only strong devices draw it; on normal
   * and weak devices the scene stays in the day whatever this says. Fixed for the engine's life: a change of mind
   * means a new engine.
   */
  evening?: boolean;
  /** No flights: the camera cuts to each view (the phone's reduced-motion setting). */
  reducedMotion?: boolean;
  /** Turn slowly on its own (radians a second), as the project page's turntable does. 0 = still. */
  autoTurn?: number;
  /** False for a picture that cannot be moved (fixed Design Lab views). */
  interactive?: boolean;
  /** False leaves the mouse wheel to the page (the project page's small view scrolls with the page). */
  wheel?: boolean;
  /** A tap: what was under it, or null for empty ground. */
  onTap?: (pick: PickInfo | null) => void;
  /** After each drawn frame (tags follow the buildings). */
  onFrame?: () => void;
};

export type ScreenPoint = { east: number; up: number; visible: boolean };

const FIELD_OF_VIEW = 45;
/** How long a builder's buildings take to sink or rise, in milliseconds. */
const SINK_MS = 700;
/** How long opened floors take to move apart, in milliseconds. */
const FLOORS_MS = 650;
/** How fast a crane's top turns, in radians a second (a full turn in about two minutes). */
const CRANE_TURN = 0.05;
/** How far the other builders' buildings sink when one is picked. */
export const STUB_HEIGHT = 0.18;

export class ExploreEngine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera: PerspectiveCamera;
  private readonly bag: Kitbag;
  private readonly lights: SceneLights;
  /** The scene is drawn in the evening (asked for, and the device is strong enough). */
  readonly evening: boolean;
  private readonly gestures = new Gestures();
  private readonly raycaster = new Raycaster();
  private world: DrawnWorld | null = null;
  private plan: CityPlan | null = null;
  private orbit: Orbit = { focusX: 0, focusY: 0, focusZ: 0, radius: 900, azimuth: 0, polar: 0.95 };
  private flight: { path: Flight; started: number } | null = null;
  /** Each builder's target height and where it is now (1 = full, STUB_HEIGHT = sunk). */
  private readonly sink = new Map<string, { from: number; to: number; started: number }>();
  private floors: { open: OpenFloors; started: number } | null = null;
  private autoTurn: number;
  /** The limits for the drawn city: how far out the camera may go (into the clouds). */
  private limits: OrbitLimits = DEFAULT_LIMITS;
  /** How far away the camera stands to see the whole city. */
  private cityRadius = DEFAULT_LIMITS.maxRadius / 2;
  /** The canvas is off screen: the slow turn waits until it is seen again. */
  private offScreen = false;
  private frameRequest = 0;
  private lastTime = 0;
  private disposed = false;
  private readonly removeListeners: (() => void)[] = [];

  constructor(private readonly options: EngineOptions) {
    this.renderer = makeRenderer(options.canvas, options.quality);
    const palette = readPalette(options.tokens);
    this.evening = Boolean(options.evening) && options.quality.evening;
    this.bag = makeKitbag(palette, {
      evening: this.evening,
      realistic: options.quality.realistic,
    });
    this.lights = addLights(this.scene, palette, options.quality, this.evening ? "evening" : "day");
    const planes = clipPlanes(this.orbit.radius);
    this.camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, planes.near, planes.far);
    this.autoTurn = options.autoTurn ?? 0;
    if (options.interactive !== false) this.listen();
    this.watchVisibility();
    this.resize();
  }

  /** Draws a city (or one builder's world) and frames it whole, without a flight. */
  setPlan(plan: CityPlan): void {
    this.closeFloors();
    if (this.world) {
      this.scene.remove(this.world.root);
      disposeWorld(this.world, this.bag);
    }
    this.plan = plan;
    this.world = drawWorld(plan, this.bag, this.options.quality);
    this.scene.add(this.world.root);
    this.sink.clear();
    const whole = frameBox(
      { ...plan.bounds, height: 0 },
      FIELD_OF_VIEW,
      this.aspect(),
      { azimuth: this.orbit.azimuth, polar: 0.95 },
      { ...DEFAULT_LIMITS, maxRadius: Number.POSITIVE_INFINITY },
    );
    this.cityRadius = whole.radius;
    this.limits = limitsFor(whole.radius);
    this.orbit = this.frameOf(plan.bounds, 0);
    this.invalidate();
  }

  /** The orbit that shows a box whole. */
  frameOf(
    box: { minX: number; maxX: number; minZ: number; maxZ: number },
    height: number,
    view: { azimuth?: number; polar?: number } = {},
  ): Orbit {
    return frameBox(
      { ...box, height },
      FIELD_OF_VIEW,
      this.aspect(),
      { azimuth: view.azimuth ?? this.orbit.azimuth, polar: view.polar ?? 0.95 },
      this.limits,
    );
  }

  /** The box of some projects' sites, and their tallest height. */
  boxOf(projectIds: readonly string[]): {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    height: number;
  } {
    const sites = (this.plan?.sites ?? []).filter((site) => projectIds.includes(site.project.id));
    if (sites.length === 0) return { minX: -50, maxX: 50, minZ: -50, maxZ: 50, height: 0 };
    return {
      minX: Math.min(...sites.map((site) => site.east - site.plan.width / 2)),
      maxX: Math.max(...sites.map((site) => site.east + site.plan.width / 2)),
      minZ: Math.min(...sites.map((site) => site.south - site.plan.depth / 2)),
      maxZ: Math.max(...sites.map((site) => site.south + site.plan.depth / 2)),
      height: Math.max(...sites.map((site) => site.plan.height)),
    };
  }

  /** Moves the camera to an orbit: a flight, or a cut when motion is reduced or `animate` is false. */
  view(target: Orbit, animate = true): void {
    const clamped = clampOrbit(target, this.limits);
    if (!animate || this.options.reducedMotion) {
      this.flight = null;
      this.orbit = clamped;
    } else {
      this.flight = { path: planFlight(this.orbit, clamped), started: performance.now() };
    }
    this.invalidate();
  }

  /** How deep the camera is in the clouds, 0 to 1 (the page fades its clouds in by it). */
  get clouds(): number {
    return cloudShare(this.orbit.radius, this.cityRadius, this.limits.maxRadius);
  }

  /** The camera's distance as a share of the whole city's view: below 1 is closer, above 1 farther out. */
  get distanceShare(): number {
    return this.orbit.radius / this.cityRadius;
  }

  /** The farthest the camera may go for this city. */
  get maxRadius(): number {
    return this.limits.maxRadius;
  }

  /** The current orbit (for tests and the page). */
  get current(): Orbit {
    return { ...this.orbit };
  }

  /** Picks a builder: the others' buildings sink to stubs. Null lifts everyone back. */
  setPicked(builderId: string | null): void {
    if (!this.world) return;
    const now = performance.now();
    for (const [id, group] of this.world.builders) {
      const to = builderId === null || id === builderId ? 1 : STUB_HEIGHT;
      if (Math.abs(group.scale.y - to) < 1e-3 && !this.sink.has(id)) continue;
      if (this.options.reducedMotion) {
        group.scale.setY(to);
        continue;
      }
      this.sink.set(id, { from: group.scale.y, to, started: now });
    }
    this.invalidate();
  }

  /** The top of a project's tallest part, in the world, for its tag. */
  topOf(projectId: string): Vector3 | null {
    const site = this.plan?.sites.find((one) => one.project.id === projectId);
    if (!site) return null;
    const scale = this.world?.builders.get(site.project.builderId)?.scale.y ?? 1;
    const tallest = site.plan.towers.reduce(
      (best, tower) => (tower.floors > (best?.floors ?? -1) ? tower : best),
      site.plan.towers[0],
    );
    const height = tallest
      ? GROUND_FLOOR_HEIGHT + tallest.floors * FLOOR_HEIGHT + 4
      : site.plan.height;
    return new Vector3(
      site.east + (tallest?.east ?? 0),
      height * scale + 2,
      site.south + (tallest?.south ?? 0),
    );
  }

  /** Turns slowly on its own (radians a second), or stops (0). */
  setAutoTurn(speed: number): void {
    this.autoTurn = speed;
    this.invalidate();
  }

  /**
   * Opens a project's floors: its towers are hidden and the tallest is drawn as separate floors that move apart.
   * Returns the opened stack's box for the camera, or null when the project has nothing to open.
   */
  openFloors(
    projectId: string,
    marks: readonly FloorMark[],
  ): { minX: number; maxX: number; minZ: number; maxZ: number; height: number } | null {
    this.closeFloors();
    const site = this.plan?.sites.find((one) => one.project.id === projectId);
    if (!site || !this.world) return null;
    const open = openFloors(this.world, site, marks, this.bag);
    if (!open) return null;
    open.group.scale.setY(this.options.reducedMotion ? 1 : 1 / FLOOR_SPREAD);
    this.scene.add(open.group);
    this.floors = { open, started: performance.now() };
    this.invalidate();
    return {
      minX: open.east - open.width,
      maxX: open.east + open.width,
      minZ: open.south - open.depth,
      maxZ: open.south + open.depth,
      height: open.height,
    };
  }

  /** Marks one opened floor as picked (null: none). */
  pickFloor(floor: number | null): void {
    if (!this.floors) return;
    pickFloor(this.floors.open, floor, this.bag);
    this.invalidate();
  }

  /** Puts the towers back if floors are open. */
  closeFloors(): void {
    if (!this.floors) return;
    closeFloors(this.floors.open);
    this.floors = null;
    this.invalidate();
  }

  /** Where a project's tag goes on the canvas (above its tallest part), or null when it is not drawn. */
  screenOfProject(projectId: string): ScreenPoint | null {
    const top = this.topOf(projectId);
    return top ? this.toScreen(top) : null;
  }

  /** Where an opened floor's tag goes on the canvas, or null. */
  screenOfFloor(floor: number): ScreenPoint | null {
    if (!this.floors) return null;
    const point = floorPoint(this.floors.open, floor);
    if (!point) return null;
    point.setY(point.y * this.floors.open.group.scale.y);
    return this.toScreen(point);
  }

  /** Where a point on the ground is on the canvas. */
  screenOfGround(east: number, south: number): ScreenPoint {
    return this.toScreen(new Vector3(east, 1, south));
  }

  /** Where a world point is on the canvas, in CSS pixels; not visible when behind the camera. */
  toScreen(point: Vector3): ScreenPoint {
    const projected = point.clone().project(this.camera);
    const { clientWidth, clientHeight } = this.options.canvas;
    return {
      east: ((projected.x + 1) / 2) * clientWidth,
      up: ((1 - projected.y) / 2) * clientHeight,
      visible: projected.z < 1 && projected.z > -1,
    };
  }

  /** Call when the canvas changes size. */
  resize(): void {
    const { canvas } = this.options;
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  /** Asks for a frame. */
  invalidate(): void {
    if (this.disposed || this.frameRequest !== 0) return;
    if (typeof requestAnimationFrame !== "function") return;
    this.frameRequest = requestAnimationFrame((time) => this.tick(time));
  }

  dispose(): void {
    this.disposed = true;
    this.closeFloors();
    if (this.frameRequest !== 0) cancelAnimationFrame(this.frameRequest);
    for (const remove of this.removeListeners) remove();
    if (this.world) disposeWorld(this.world, this.bag);
    this.bag.dispose();
    this.lights.dispose();
    this.renderer.dispose();
  }

  private aspect(): number {
    const { clientWidth, clientHeight } = this.options.canvas;
    return clientHeight > 0 ? clientWidth / clientHeight : 1;
  }

  private tick(time: number): void {
    this.frameRequest = 0;
    const elapsed = this.lastTime === 0 ? 16 : Math.min(time - this.lastTime, 100);
    this.lastTime = time;
    let moving = false;

    if (this.flight) {
      const since = time - this.flight.started;
      this.orbit = flightAt(this.flight.path, since);
      if (flightDone(this.flight.path, since)) {
        this.orbit = this.flight.path.to;
        this.flight = null;
      } else moving = true;
    } else if (
      this.autoTurn &&
      !this.offScreen &&
      this.gestures.active === 0 &&
      !this.options.reducedMotion
    ) {
      this.orbit = {
        ...this.orbit,
        azimuth: this.orbit.azimuth + (this.autoTurn * elapsed) / 1000,
      };
      moving = true;
    }

    if (this.floors && this.floors.open.group.scale.y < 1) {
      const share = Math.min((time - this.floors.started) / FLOORS_MS, 1);
      const eased = 1 - Math.pow(1 - share, 3);
      this.floors.open.group.scale.setY(1 / FLOOR_SPREAD + (1 - 1 / FLOOR_SPREAD) * eased);
      if (share < 1) moving = true;
    }

    if (this.world) {
      for (const [id, step] of this.sink) {
        const group = this.world.builders.get(id);
        if (!group) continue;
        const share = Math.min((time - step.started) / SINK_MS, 1);
        const eased = 1 - Math.pow(1 - share, 3);
        group.scale.setY(step.from + (step.to - step.from) * eased);
        if (share >= 1) this.sink.delete(id);
        else moving = true;
      }
    }

    // Cranes turn slowly, but only on frames drawn anyway: they never keep a still scene drawing.
    if (this.world && !this.options.reducedMotion) {
      for (const spinner of this.world.spinners) {
        spinner.rotation.set(0, Number(spinner.userData.turn ?? 0) + (time / 1000) * CRANE_TURN, 0);
      }
    }

    const at = cameraPosition(this.orbit);
    this.camera.position.set(at.east, at.up, at.south);
    this.camera.lookAt(this.orbit.focusX, this.orbit.focusY, this.orbit.focusZ);
    // The clip planes follow the camera's distance (also through a flight's hop), so the depth buffer keeps
    // millimetres apart near the ground at every distance (camera/clip.ts).
    const planes = clipPlanes(this.orbit.radius);
    this.camera.near = planes.near;
    this.camera.far = planes.far;
    this.camera.updateProjectionMatrix();
    this.lights.follow(this.orbit.focusX, this.orbit.focusZ, Math.max(this.orbit.radius, 200));
    fitFog(this.scene, this.orbit.radius, this.options.quality.realistic);
    this.renderer.render(this.scene, this.camera);
    this.options.onFrame?.();
    if (moving) this.invalidate();
    else this.lastTime = 0;
  }

  private pickAt(clientX: number, clientY: number): PickInfo | null {
    if (!this.world) return null;
    const rect = this.options.canvas.getBoundingClientRect();
    const pointer = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(pointer, this.camera);
    const targets = [
      ...(this.floors ? [this.floors.open.group] : []),
      ...this.world.builders.values(),
    ];
    for (const hit of this.raycaster.intersectObjects(targets, true)) {
      const pick = pickOf(hit.object, hit.instanceId);
      if (pick && pick.projectId) return pick;
    }
    return null;
  }

  /** Pauses the slow turn while the canvas is off screen, and starts it again once it is seen. */
  private watchVisibility(): void {
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (!entry) return;
      this.offScreen = !entry.isIntersecting;
      this.lastTime = 0;
      if (!this.offScreen) this.invalidate();
    });
    observer.observe(this.options.canvas);
    this.removeListeners.push(() => observer.disconnect());
  }

  private listen(): void {
    const canvas = this.options.canvas;
    const on = <Name extends keyof HTMLElementEventMap>(
      name: Name,
      handler: (event: HTMLElementEventMap[Name]) => void,
      passive = true,
    ) => {
      canvas.addEventListener(name, handler as EventListener, { passive });
      this.removeListeners.push(() => canvas.removeEventListener(name, handler as EventListener));
    };
    on("pointerdown", (event) => {
      canvas.setPointerCapture?.(event.pointerId);
      this.gestures.down(event.pointerId, event.clientX, event.clientY, performance.now());
    });
    on("pointermove", (event) => {
      const action = this.gestures.move(event.pointerId, event.clientX, event.clientY);
      if (!action) return;
      this.flight = null;
      if (action.type === "drag") {
        this.orbit = dragOrbit(this.orbit, action.dx, action.dy, this.limits);
      }
      if (action.type === "pinch") this.orbit = zoomOrbit(this.orbit, action.factor, this.limits);
      this.invalidate();
    });
    on("pointerup", (event) => {
      const action = this.gestures.up(
        event.pointerId,
        event.clientX,
        event.clientY,
        performance.now(),
      );
      if (action?.type === "tap") this.options.onTap?.(this.pickAt(action.east, action.up));
    });
    on("pointercancel", (event) => this.gestures.cancel(event.pointerId));
    if (this.options.wheel === false) return;
    on(
      "wheel",
      (event) => {
        event.preventDefault();
        this.flight = null;
        this.orbit = zoomOrbit(this.orbit, wheelFactor(event.deltaY), this.limits);
        this.invalidate();
      },
      false,
    );
  }
}
