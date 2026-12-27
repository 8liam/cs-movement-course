import type { EditorCamera, Spot } from './camera';
import { EDGE_PIXELS, FAST_KEYS, FLY_KEYS, MOST_NOTCHES, NOTCH } from './view.config';

type Grip = 'look' | 'pan';

function flyKey(code: string): (typeof FLY_KEYS)[keyof typeof FLY_KEYS] | undefined {
  return Object.entries(FLY_KEYS).find(([key]) => key === code)?.[1];
}

/** Looks around, flies and zooms, with the right mouse button, the wheel and WASD. */
export class ViewControls {
  private readonly camera: EditorCamera;
  private readonly surface: HTMLElement;
  /** Units to what is under the pointer, or null for nothing. */
  private readonly distanceAt: (spot: Spot) => number | null;
  private readonly held = new Set<string>();
  private grip: Grip | null = null;
  private panDistance = 0;

  constructor(camera: EditorCamera, surface: HTMLElement, distanceAt: (spot: Spot) => number | null) {
    this.camera = camera;
    this.surface = surface;
    this.distanceAt = distanceAt;
  }

  get active(): Grip | null {
    return this.grip;
  }

  /** The middle button always pushes the picture, and so does the right one where there is nothing to look around at. */
  take(spot: Spot, isMiddle: boolean): void {
    this.grip = isMiddle || this.camera.isFlat ? 'pan' : 'look';
    this.panDistance = this.distanceAt(spot) ?? this.camera.speed;
  }

  letGo(): void {
    this.grip = null;
    this.held.clear();
    if (document.pointerLockElement === this.surface) document.exitPointerLock();
  }

  move({ movementX, movementY, clientX, clientY }: PointerEvent): void {
    if (this.grip === 'pan') this.camera.pan(movementX, movementY, this.panDistance);
    if (this.grip !== 'look') return;
    this.camera.look(movementX, movementY);
    const isAtEdge = clientX < EDGE_PIXELS || clientY < EDGE_PIXELS || clientX > innerWidth - EDGE_PIXELS || clientY > innerHeight - EDGE_PIXELS;
    // Where the browser refuses, the hand has to start over. Nothing is lost.
    if (isAtEdge && document.pointerLockElement === null) void Promise.resolve(this.surface.requestPointerLock()).catch(() => undefined);
  }

  /** True for a key that flies. */
  press(code: string): boolean {
    if (this.grip !== 'look' || (flyKey(code) === undefined && !FAST_KEYS.includes(code))) return false;
    this.held.add(code);
    return true;
  }

  release(code: string): void {
    this.held.delete(code);
  }

  /** Goes on for one frame. True while a key is held. */
  fly(seconds: number): boolean {
    const way = { ahead: 0, right: 0, up: 0 };
    for (const code of this.held) {
      const [axis, by] = flyKey(code) ?? [null, 0];
      if (axis !== null) way[axis] += by;
    }
    if (way.ahead === 0 && way.right === 0 && way.up === 0) return false;
    this.camera.fly({ ...way, isFast: FAST_KEYS.some((code) => this.held.has(code)) }, seconds);
    return true;
  }

  /** While looking around it changes how fast that goes, and otherwise it goes closer or away. */
  wheel({ deltaY, deltaMode }: WheelEvent, spot: Spot): void {
    const pixels = deltaMode === WheelEvent.DOM_DELTA_PIXEL ? deltaY : deltaY * NOTCH;
    const notches = Math.max(-MOST_NOTCHES, Math.min(MOST_NOTCHES, -pixels / NOTCH));
    if (this.grip === 'look') this.camera.changeSpeed(notches);
    else this.camera.zoom(notches, spot, this.distanceAt(spot));
  }
}
