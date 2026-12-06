/**
 * Turns pointer downs, moves and ups (mouse, pen or fingers) into what the camera does (ADR-234): one pointer that
 * moves drags (turns the camera), two pointers pinch (zoom), and a pointer that goes down and up having moved less
 * than TAP_SLOP pixels is a tap. Pure: the scene passes plain numbers, so it is unit tested without a browser.
 */

/** A pointer that moves less than this many pixels between down and up is a tap. */
export const TAP_SLOP = 5;
/** A press longer than this is not a tap (a held finger is someone looking). */
export const TAP_MAX_MS = 600;

export type GestureAction =
  | { type: "drag"; dx: number; dy: number }
  | { type: "pinch"; factor: number }
  | { type: "tap"; east: number; up: number };

type Pointer = { east: number; up: number; startX: number; startY: number; startTime: number };

export class Gestures {
  private readonly pointers = new Map<number, Pointer>();
  /** Set once a gesture used two pointers, so lifting them is never a tap. */
  private pinched = false;
  private moved = false;

  down(id: number, east: number, up: number, time: number): void {
    if (this.pointers.size === 0) {
      this.pinched = false;
      this.moved = false;
    }
    this.pointers.set(id, { east: east, up: up, startX: east, startY: up, startTime: time });
    if (this.pointers.size > 1) this.pinched = true;
  }

  move(id: number, east: number, up: number): GestureAction | null {
    const pointer = this.pointers.get(id);
    if (!pointer) return null;
    if (this.pointers.size >= 2) {
      const others = [...this.pointers.entries()].filter(([key]) => key !== id);
      const other = others[0]?.[1];
      if (!other) return null;
      const before = Math.hypot(pointer.east - other.east, pointer.up - other.up);
      const after = Math.hypot(east - other.east, up - other.up);
      pointer.east = east;
      pointer.up = up;
      this.moved = true;
      if (before < 1 || after < 1) return null;
      // Fingers apart (after > before) comes closer: a factor below 1.
      return { type: "pinch", factor: before / after };
    }
    const dx = east - pointer.east;
    const dy = up - pointer.up;
    pointer.east = east;
    pointer.up = up;
    if (!this.moved && Math.hypot(east - pointer.startX, up - pointer.startY) < TAP_SLOP)
      return null;
    this.moved = true;
    return { type: "drag", dx, dy };
  }

  up(id: number, east: number, up: number, time: number): GestureAction | null {
    const pointer = this.pointers.get(id);
    this.pointers.delete(id);
    if (!pointer) return null;
    const still = Math.hypot(east - pointer.startX, up - pointer.startY) < TAP_SLOP;
    if (
      this.pointers.size === 0 &&
      !this.pinched &&
      !this.moved &&
      still &&
      time - pointer.startTime <= TAP_MAX_MS
    ) {
      return { type: "tap", east: east, up: up };
    }
    return null;
  }

  cancel(id: number): void {
    this.pointers.delete(id);
  }

  /** How many pointers are down now. */
  get active(): number {
    return this.pointers.size;
  }
}
