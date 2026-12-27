import { boxCorners } from '../geometry/convex';
import type { Box, Point } from '../geometry/geometry.types';
import { add, dot, length, scale, subtract } from '../geometry/vector';
import type { Ray } from '../editor/pick';
import { clamp } from '../../utils/clamp';
import { FOV_ASPECT } from '../render/render.config';
import type { View } from '../render/stage.types';
import { DOLLY, EDITOR_FOV, FIRST_LOOK, FLAT_HEIGHT, FOCUS_ROOM, FLY_SPEED, IN_VIEW, LOOK_SPEED, MOST_PITCH } from './camera.config';

/** free flies. The others look along one axis, without perspective. */
export const CAMERA_MODES = ['free', 'top', 'front', 'side'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];
export type FlatMode = Exclude<CameraMode, 'free'>;

/** A place on the canvas in pixels, from its top left corner. */
export interface Spot {
  readonly x: number;
  readonly y: number;
}

/** Where a point of the map is on the canvas. */
export interface Projected extends Spot {
  /** Units in front of the camera. In a flat view it says nothing about size. */
  readonly depth: number;
}

/** Ways to go, each from -1 to 1. */
export interface Steering {
  readonly ahead: number;
  readonly right: number;
  readonly up: number;
  readonly isFast: boolean;
}

export interface CameraAxes {
  readonly right: Point;
  readonly up: Point;
  readonly ahead: Point;
}

/** Where the camera is, to come back to it later. */
export interface CameraState {
  readonly mode: CameraMode;
  readonly at: Point;
  readonly yaw: number;
  readonly pitch: number;
  readonly flatAt: Point;
  readonly flatHeight: number;
}

/** From above north is up. From the front a player looks north, and from the side a course to the north runs to the right. */
const FLAT_ANGLES = {
  top: { yaw: 0, pitch: -90 },
  front: { yaw: 0, pitch: 0 },
  side: { yaw: 90, pitch: 0 },
} as const satisfies Record<FlatMode, { readonly yaw: number; readonly pitch: number }>;

const RADIANS = Math.PI / 180;
/** Closer than this is as good as behind the camera. */
const NEAR = 1;

/** Whole numbers for the flat views, so that a pixel to the side is nothing up. */
function clean(value: number): number {
  return Math.abs(value) < 1e-12 ? 0 : value;
}

/** The camera of the editor, as numbers. What it sees is a line of sight for each pixel, and back. */
export class EditorCamera {
  private current: CameraMode = 'free';
  private at: Point = [0, 0, 0];
  private freeYaw = 0;
  private freePitch = 0;
  private flatAt: Point = [0, 0, 0];
  private flatUnits: number = FLAT_HEIGHT.start;
  private width = 1;
  private height = 1;
  private flySpeed: number = FLY_SPEED.start;
  /** Asked for with every point that is drawn, so it is worked out once for each way to look. */
  private known: { readonly yaw: number; readonly pitch: number; readonly axes: CameraAxes } | null = null;

  get mode(): CameraMode {
    return this.current;
  }

  get isFlat(): boolean {
    return this.current !== 'free';
  }

  get position(): Point {
    return this.isFlat ? this.flatAt : this.at;
  }

  get yaw(): number {
    return this.current === 'free' ? this.freeYaw : FLAT_ANGLES[this.current].yaw;
  }

  get pitch(): number {
    return this.current === 'free' ? this.freePitch : FLAT_ANGLES[this.current].pitch;
  }

  /** Units from the top to the bottom of a flat view. */
  get flatHeight(): number {
    return this.flatUnits;
  }

  get speed(): number {
    return this.flySpeed;
  }

  get size(): { readonly width: number; readonly height: number } {
    return { width: this.width, height: this.height };
  }

  get state(): CameraState {
    return { mode: this.current, at: this.at, yaw: this.freeYaw, pitch: this.freePitch, flatAt: this.flatAt, flatHeight: this.flatUnits };
  }

  restore({ mode, at, yaw, pitch, flatAt, flatHeight }: CameraState): void {
    this.current = mode;
    this.at = at;
    this.freeYaw = yaw;
    this.freePitch = pitch;
    this.flatAt = flatAt;
    this.flatUnits = flatHeight;
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
  }

  /**
   * Behind a spawn and above it, with the way ahead in sight. `inSight` says how far it can go from the eyes
   * of the player to there. The closer it has to stay, the more it looks the way the player does.
   */
  startAt([x, y, z]: Point, yaw: number, inSight: (eyes: Point, wanted: Point) => Point): void {
    const { eyes: high, back, aside, up, pitch, yaw: turned } = FIRST_LOOK;
    const { ahead, right } = this.axesOf(yaw, 0);
    const eyes: Point = [x, y + high, z];
    const wanted = add(add([x, y + up, z], scale(ahead, -back)), scale(right, aside));
    this.at = inSight(eyes, wanted);
    const part = length(subtract(this.at, eyes)) / length(subtract(wanted, eyes));
    this.freeYaw = yaw + turned * part;
    this.freePitch = pitch * part;
    this.flatAt = [x, y, z];
  }

  /** The flat views look at what the free one had in front of it, so that nobody gets lost. */
  setMode(mode: CameraMode, focus: Point | null): void {
    if (mode === this.current) return;
    if (focus !== null && this.current === 'free') this.flatAt = focus;
    this.current = mode;
  }

  look(dx: number, dy: number): void {
    this.freeYaw = (this.freeYaw - dx * LOOK_SPEED) % 360;
    this.freePitch = clamp(this.freePitch - dy * LOOK_SPEED, -MOST_PITCH, MOST_PITCH);
  }

  fly({ ahead, right, up, isFast }: Steering, seconds: number): void {
    const by = this.flySpeed * (isFast ? FLY_SPEED.fast : 1) * seconds;
    const axes = this.axes();
    const way = add(add(scale(axes.ahead, ahead), scale(axes.right, right)), [0, up, 0]);
    this.at = add(this.at, scale(way, by));
  }

  changeSpeed(notches: number): void {
    this.flySpeed = clamp(this.flySpeed * FLY_SPEED.step ** notches, FLY_SPEED.least, FLY_SPEED.most);
  }

  /** Drags the picture along with the pointer. `distance` is how far away what is dragged is. */
  pan(dx: number, dy: number, distance: number): void {
    const units = this.unitsPerPixel(distance);
    const { right, up } = this.axes();
    const by = add(scale(right, -dx * units), scale(up, dy * units));
    if (this.isFlat) this.flatAt = add(this.flatAt, by);
    else this.at = add(this.at, by);
  }

  /** Closer to what is under the pointer, or further away. `distance` is how far that is, or null for nothing. */
  zoom(notches: number, spot: Spot, distance: number | null): void {
    if (this.isFlat) {
      const before = this.rayAt(spot).from;
      this.flatUnits = clamp(this.flatUnits * FLAT_HEIGHT.step ** -notches, FLAT_HEIGHT.least, FLAT_HEIGHT.most);
      // What is under the pointer stays there.
      this.flatAt = add(this.flatAt, subtract(before, this.rayAt(spot).from));
      return;
    }
    const step = clamp((distance ?? DOLLY.without) * DOLLY.part, DOLLY.least, DOLLY.most);
    this.at = add(this.at, scale(this.rayAt(spot).along, step * notches));
  }

  /** Looks down at least this steeply. */
  lookDown(pitch: number): void {
    this.freePitch = Math.min(this.freePitch, pitch);
  }

  /** Puts something in the middle, and as large as it fits. `inSight` keeps the free camera on this side of a wall. */
  focus(box: Box, inSight: (middle: Point, wanted: Point) => Point): void {
    const middle = scale(add(box.min, box.max), 0.5);
    const { right, up, ahead } = this.axes();
    const reach = (axis: Point): number => Math.max(...boxCorners(box).map((corner) => Math.abs(dot(subtract(corner, middle), axis))));
    const [across, high] = [reach(right), reach(up)];
    const aspect = this.width / this.height;
    if (this.isFlat) {
      this.flatAt = middle;
      this.flatUnits = clamp(Math.max(high, across / aspect, FOCUS_ROOM.least) * 2 * FOCUS_ROOM.flat, FLAT_HEIGHT.least, FLAT_HEIGHT.most);
      return;
    }
    const size = Math.max(high, across / aspect, FOCUS_ROOM.least / 2);
    this.at = inSight(middle, subtract(middle, scale(ahead, (size / this.slope()) * FOCUS_ROOM.free + reach(ahead))));
  }

  /** Is all of something in the picture, and large enough to work on? What is in front of it does not count. */
  shows(box: Box): boolean {
    const spots = boxCorners(box).map((corner) => this.project(corner));
    const seen = spots.filter((spot) => spot !== null);
    if (seen.length < spots.length) return false;
    const [xs, ys] = [seen.map(({ x }) => x), seen.map(({ y }) => y)];
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const { edge, least } = IN_VIEW;
    const isInside = left >= edge && top >= edge && right <= this.width - edge && bottom <= this.height - edge;
    return isInside && Math.max((right - left) / this.width, (bottom - top) / this.height) >= least;
  }

  /**
   * Moves, without turning, so that all of something is in the picture. It stays when that is so already and
   * nothing hides the middle of it.
   * Where `inSight` keeps it too close to see all of it, it goes behind what is in the way.
   */
  reveal(box: Box, inSight: (middle: Point, wanted: Point) => Point): void {
    const middle = scale(add(box.min, box.max), 0.5);
    const isHidden = !this.isFlat && length(subtract(inSight(middle, this.at), this.at)) > NEAR;
    if (!isHidden && this.shows(box)) return;
    this.focus(box, inSight);
    if (!this.shows(box)) this.focus(box, (_, wanted) => wanted);
  }

  /** The line of sight through a pixel. */
  rayAt({ x, y }: Spot): Ray {
    const [across, high] = [(2 * x) / this.width - 1, 1 - (2 * y) / this.height];
    const { right, up, ahead } = this.axes();
    const aspect = this.width / this.height;
    if (this.isFlat) {
      const half = this.flatUnits / 2;
      return { from: add(this.flatAt, add(scale(right, across * half * aspect), scale(up, high * half))), along: ahead };
    }
    const slope = this.slope();
    const way = add(ahead, add(scale(right, across * slope * aspect), scale(up, high * slope)));
    return { from: this.at, along: scale(way, 1 / length(way)) };
  }

  /** Null for what is behind the camera. */
  project(point: Point): Projected | null {
    const { right, up, ahead } = this.axes();
    const offset = subtract(point, this.position);
    const depth = dot(offset, ahead);
    const aspect = this.width / this.height;
    if (!this.isFlat && depth < NEAR) return null;
    const half = this.isFlat ? this.flatUnits / 2 : depth * this.slope();
    return {
      x: ((dot(offset, right) / (half * aspect) + 1) * this.width) / 2,
      y: ((1 - dot(offset, up) / half) * this.height) / 2,
      depth,
    };
  }

  /** How many units one pixel is, at a distance. */
  unitsPerPixel(distance: number): number {
    return (this.isFlat ? this.flatUnits : Math.max(NEAR, distance) * 2 * this.slope()) / this.height;
  }

  /** Units in front of the camera. */
  depthOf(point: Point): number {
    return dot(subtract(point, this.position), this.axes().ahead);
  }

  axes(): CameraAxes {
    const { yaw, pitch } = this;
    if (this.known?.yaw !== yaw || this.known.pitch !== pitch) this.known = { yaw, pitch, axes: this.axesOf(yaw, pitch) };
    return this.known.axes;
  }

  /** Writes itself down for the renderer. */
  toView(view: View): void {
    [view.x, view.y, view.z] = this.position;
    view.yaw = this.yaw;
    view.pitch = this.pitch;
    view.fov = EDITOR_FOV;
    view.submerged = false;
    view.room = null;
    view.isClear = true;
    view.flatHeight = this.isFlat ? this.flatUnits : null;
  }

  /** Height of the picture one unit in front of the camera, from its middle. */
  private slope(): number {
    return Math.tan((EDITOR_FOV * RADIANS) / 2) / FOV_ASPECT;
  }

  private axesOf(yaw: number, pitch: number): CameraAxes {
    const [sinYaw, cosYaw] = [Math.sin(yaw * RADIANS), Math.cos(yaw * RADIANS)];
    const [sinPitch, cosPitch] = [Math.sin(pitch * RADIANS), Math.cos(pitch * RADIANS)];
    return {
      right: [clean(cosYaw), 0, clean(-sinYaw)],
      up: [clean(sinYaw * sinPitch), clean(cosPitch), clean(cosYaw * sinPitch)],
      ahead: [clean(-sinYaw * cosPitch), clean(sinPitch), clean(-cosYaw * cosPitch)],
    };
  }
}
